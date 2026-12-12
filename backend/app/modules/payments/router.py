"""Routes des paiements (docs/API.md, sections 4 et 5)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Header, Query, Request, status
from fastapi.responses import RedirectResponse

from app.core.db import DbSession
from app.core.errors import not_found
from app.core.payments import get_gateway, verify_webhook
from app.core.rate_limit import limiter
from app.modules.identity.deps import AdminAuth, VerifiedAuth
from app.modules.notifications.service import NotifierDep
from app.modules.payments import service
from app.modules.payments.schemas import AdminPaymentOut, AdminPaymentPage, CheckoutIn, CheckoutOut, RefundIn

router = APIRouter(tags=["Paiements"])


@router.post("/courses/{course_id}/checkout", response_model=CheckoutOut, status_code=status.HTTP_201_CREATED)
async def checkout(course_id: uuid.UUID, body: CheckoutIn, auth: VerifiedAuth, db: DbSession) -> CheckoutOut:
    await limiter.hit(f"checkout:{auth.user.id}", limit=20, window_s=3600)
    return await service.start_checkout(db, auth.user, course_id, body)


@router.post("/webhooks/stripe", status_code=status.HTTP_200_OK)
async def stripe_webhook(
    request: Request,
    db: DbSession,
    notifier: NotifierDep,
    stripe_signature: Annotated[str | None, Header(alias="Stripe-Signature")] = None,
) -> dict[str, bool]:
    """Authentifié par la signature Stripe (pas de session ni de jeton CSRF)."""
    event = verify_webhook(await request.body(), stripe_signature)
    await service.handle_event(db, notifier, event)
    return {"received": True}


@router.get("/dev/checkout/{session_id}", include_in_schema=False)
async def simulated_checkout(session_id: str, db: DbSession, notifier: NotifierDep) -> RedirectResponse:
    """Page de paiement simulée (développement et tests, sans Stripe) : l'achat est validé aussitôt."""
    if not get_gateway().simulated:
        raise not_found("Page")
    course = await service.complete_simulated(db, notifier, session_id)
    return RedirectResponse(f"/courses/{course.slug}?checkout=success", status_code=status.HTTP_303_SEE_OTHER)


@router.get("/admin/payments", response_model=AdminPaymentPage)
async def list_payments(
    auth: AdminAuth,
    db: DbSession,
    status_: Annotated[Literal["paid", "refunded", "all"], Query(alias="status")] = "all",
    q: Annotated[str | None, Query(max_length=100)] = None,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
) -> AdminPaymentPage:
    return await service.list_payments(db, status=status_, q=q, cursor=cursor)


@router.post(
    "/admin/payments/{payment_id}/refund",
    response_model=AdminPaymentOut,
    status_code=status.HTTP_202_ACCEPTED,
)
async def refund(
    payment_id: uuid.UUID, body: RefundIn, auth: AdminAuth, db: DbSession, notifier: NotifierDep
) -> AdminPaymentOut:
    """Lance le remboursement chez Stripe ; ses effets suivent le webhook charge.refunded."""
    return await service.request_refund(db, notifier, auth.user, payment_id, body)
