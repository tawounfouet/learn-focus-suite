"""Argent : paiements (docs/BACKOFFICE.md, 8.5)."""

from typing import Any

from markupsafe import Markup
from sqladmin.filters import AllUniqueStringValuesFilter
from starlette.requests import Request

from app.backoffice.views.base import ChoiceFilter, ReadOnlyView, details_link, enum_filter, euros
from app.core.config import get_settings
from app.modules.payments.models import Payment, PaymentStatus

PAYMENT_STATUS = {
    PaymentStatus.PENDING: "En attente",
    PaymentStatus.PAID: "Payé",
    PaymentStatus.REFUNDED: "Remboursé",
}


def _waived(model: Any, _: str, request: Request) -> Any:
    value = model.withdrawal_waived_at
    if value is None:
        return Markup("<span class='text-warning'>non enregistrée</span>")
    return Markup("<strong>{}</strong> (preuve de la renonciation au délai de rétractation)").format(
        value.strftime("%d/%m/%Y %H:%M:%S %Z")
    )


class PaymentAdmin(ReadOnlyView, model=Payment):
    name = "Paiement"
    name_plural = "Paiements"
    icon = "fa-solid fa-euro-sign"
    category = "Argent"
    column_list = [
        Payment.user_id,
        Payment.course_id,
        Payment.status,
        Payment.amount_cents,
        Payment.tax_cents,
        Payment.country,
        Payment.paid_at,
        Payment.refunded_at,
        Payment.refund_requested_at,
    ]
    column_labels = {
        Payment.user_id: "Apprenant",
        Payment.course_id: "Cours",
        Payment.status: "Statut",
        Payment.amount_cents: "Montant TTC",
        Payment.tax_cents: "TVA",
        Payment.country: "Pays",
        Payment.paid_at: "Payé le",
        Payment.refunded_at: "Remboursé le",
        Payment.refund_requested_at: "Remboursement demandé",
        Payment.withdrawal_waived_at: "Renonciation au délai",
        Payment.stripe_session_id: "Session Stripe",
        Payment.stripe_payment_intent_id: "Payment intent",
    }
    column_formatters = {
        Payment.user_id: details_link("user", "user_id"),
        Payment.course_id: details_link("course", "course_id"),
        Payment.amount_cents: euros("amount_cents"),
        Payment.tax_cents: euros("tax_cents"),
    }
    column_formatters_detail = {
        Payment.user_id: details_link("user", "user_id", full=True),
        Payment.course_id: details_link("course", "course_id", full=True),
        Payment.amount_cents: euros("amount_cents"),
        Payment.tax_cents: euros("tax_cents"),
        Payment.withdrawal_waived_at: _waived,
    }
    column_searchable_list = [Payment.stripe_session_id, Payment.stripe_payment_intent_id]
    email_join = "user_id"
    link_params = {"user_id": Payment.user_id, "course_id": Payment.course_id}
    column_sortable_list = [Payment.created_at, Payment.paid_at, Payment.amount_cents]
    column_default_sort = (Payment.created_at, True)
    column_filters = [
        enum_filter(Payment.status, "Statut", PAYMENT_STATUS),
        AllUniqueStringValuesFilter(Payment.country, title="Pays"),
        ChoiceFilter(
            "refund_pending",
            "Remboursement en cours",
            [("yes", "Oui", Payment.refund_requested_at.is_not(None) & Payment.refunded_at.is_(None))],
        ),
    ]

    def studio_url(self, model: Any) -> str | None:
        return "/studio/payments"

    async def details_extras(self, request: Request, model: Any) -> list[tuple[str, str, str | None]]:
        # Lien vers le tableau de bord Stripe, sans appel à l'API Stripe.
        key = get_settings().stripe_secret_key
        test = key is None or key.get_secret_value().startswith("sk_test")
        base = "https://dashboard.stripe.com/test" if test else "https://dashboard.stripe.com"
        extras: list[tuple[str, str, str | None]] = []
        if model.stripe_payment_intent_id:
            extras.append(
                ("Stripe", "Ouvrir le paiement", f"{base}/payments/{model.stripe_payment_intent_id}")
            )
        return extras
