"""Passerelle de paiement : Stripe en recette et en production, simulée en développement et en test.

Les appels réseau à Stripe passent par un fil séparé (SDK synchrone). Les événements reçus par le
webhook sont traités comme de simples dictionnaires (JSON vérifié par signature) : le mode simulé
produit les mêmes, ce qui fait passer les deux modes par le même code métier."""

import asyncio
import json
import secrets
from dataclasses import dataclass
from functools import lru_cache
from typing import TYPE_CHECKING, Any

import stripe

from app.core.config import get_settings
from app.core.errors import ApiError

if TYPE_CHECKING:
    from stripe.params.checkout._session_create_params import SessionCreateParams


@dataclass(frozen=True)
class CheckoutRequest:
    reference: str  # identifiant du paiement LearnHub (métadonnées, clé d'idempotence)
    user_id: str
    course_id: str
    email: str
    title: str
    amount_cents: int  # TTC
    currency: str
    tax_code: str
    success_url: str
    cancel_url: str


@dataclass(frozen=True)
class CheckoutSession:
    id: str
    url: str


class PaymentGateway:
    simulated = False

    async def create_checkout(self, request: CheckoutRequest) -> CheckoutSession:
        raise NotImplementedError

    async def refund(self, payment_intent_id: str, *, reference: str, reason: str) -> None:
        raise NotImplementedError


class StripeGateway(PaymentGateway):
    def __init__(self, api_key: str) -> None:
        self.client = stripe.StripeClient(api_key, max_network_retries=2)

    async def create_checkout(self, request: CheckoutRequest) -> CheckoutSession:
        metadata = {
            "payment_id": request.reference,
            "user_id": request.user_id,
            "course_id": request.course_id,
        }
        params: SessionCreateParams = {
            "mode": "payment",
            "line_items": [
                {
                    "quantity": 1,
                    "price_data": {
                        "currency": request.currency.lower(),
                        "unit_amount": request.amount_cents,
                        # Prix saisi TTC (D9) : Stripe Tax en déduit la TVA du pays de l'acheteur.
                        "tax_behavior": "inclusive",
                        "product_data": {"name": request.title, "tax_code": request.tax_code},
                    },
                }
            ],
            "automatic_tax": {"enabled": True},
            "billing_address_collection": "required",
            "customer_email": request.email,
            "client_reference_id": request.user_id,
            "locale": "fr",
            "metadata": metadata,
            "payment_intent_data": {"metadata": metadata},
            "success_url": request.success_url,
            "cancel_url": request.cancel_url,
        }
        try:
            session = await asyncio.to_thread(
                self.client.v1.checkout.sessions.create,
                params,
                {"idempotency_key": f"checkout-{request.reference}"},
            )
        except stripe.StripeError as error:
            raise ApiError(
                "payment_provider_error", 502, "Le paiement n'a pas pu être ouvert. Réessayez."
            ) from error
        if not session.url:
            raise ApiError("payment_provider_error", 502, "Le paiement n'a pas pu être ouvert. Réessayez.")
        return CheckoutSession(id=session.id, url=session.url)

    async def refund(self, payment_intent_id: str, *, reference: str, reason: str) -> None:
        try:
            await asyncio.to_thread(
                self.client.v1.refunds.create,
                {
                    "payment_intent": payment_intent_id,
                    "metadata": {"payment_id": reference, "reason": reason},
                },
                {"idempotency_key": f"refund-{reference}"},
            )
        except stripe.StripeError as error:
            raise ApiError(
                "payment_provider_error", 502, "Stripe a refusé le remboursement. Réessayez plus tard."
            ) from error


class SimulatedGateway(PaymentGateway):
    """Développement et tests sans compte Stripe : la page de paiement est une route de l'API qui
    valide aussitôt l'achat (voir payments.router.simulated_checkout)."""

    simulated = True

    async def create_checkout(self, request: CheckoutRequest) -> CheckoutSession:
        session_id = f"cs_simulated_{secrets.token_hex(12)}"
        return CheckoutSession(id=session_id, url=f"/api/v1/dev/checkout/{session_id}")

    async def refund(self, payment_intent_id: str, *, reference: str, reason: str) -> None:
        return None


@lru_cache
def _gateway() -> PaymentGateway | None:
    settings = get_settings()
    if settings.payments_mode == "stripe" and settings.stripe_secret_key is not None:
        return StripeGateway(settings.stripe_secret_key.get_secret_value())
    if settings.payments_mode == "simulated":
        return SimulatedGateway()
    return None


def get_gateway() -> PaymentGateway:
    gateway = _gateway()
    if gateway is None:
        raise ApiError("payments_unavailable", 503, "Le paiement en ligne n'est pas configuré.")
    return gateway


def verify_webhook(payload: bytes, signature: str | None) -> dict[str, Any]:
    """Vérifie l'en-tête Stripe-Signature (HMAC, 5 minutes de tolérance) et renvoie l'événement."""
    secret = get_settings().stripe_webhook_secret
    if secret is None or not secret.get_secret_value():
        raise ApiError("payments_unavailable", 503, "Le paiement en ligne n'est pas configuré.")
    try:
        stripe.WebhookSignature.verify_header(payload, signature, secret.get_secret_value(), tolerance=300)
    except stripe.SignatureVerificationError as error:
        raise ApiError("invalid_signature", 400, "Signature du webhook invalide.") from error
    event = json.loads(payload)
    if not isinstance(event, dict):
        raise ApiError("invalid_signature", 400, "Événement illisible.")
    return event
