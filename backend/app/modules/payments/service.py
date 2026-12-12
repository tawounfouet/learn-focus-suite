"""Achat des cours payants (Stripe Checkout), webhook idempotent et remboursements (R3, R13).

Aucune inscription n'est créée à l'ouverture du paiement : seul l'événement
`checkout.session.completed`, signé par Stripe, crée le paiement payé et l'inscription, dans la
même transaction. Un remboursement (par un admin ou depuis Stripe) ne prend effet qu'à
réception de `charge.refunded` : accès retiré, certificat révoqué, avis masqué."""

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from sqlalchemy import delete, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.cursor import decode_cursor, encode_cursor
from app.core.errors import ApiError, not_found, validation_error
from app.core.ids import new_id
from app.core.payments import CheckoutRequest, get_gateway
from app.modules.admin.models import audit
from app.modules.catalog.models import Course, CourseStatus
from app.modules.catalog.service import find_enrollment
from app.modules.community.models import CourseReview
from app.modules.community.service import refresh_course_rating
from app.modules.identity.models import User
from app.modules.learning.models import Certificate, Enrollment, EnrollmentStatus
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier
from app.modules.payments.models import Payment, PaymentStatus
from app.modules.payments.schemas import (
    AdminPaymentOut,
    AdminPaymentPage,
    CheckoutIn,
    CheckoutOut,
    PaymentCourseOut,
    PaymentUserOut,
    RefundIn,
)

log = logging.getLogger(__name__)

PAGE_SIZE = 50
PENDING_TTL = timedelta(hours=48)  # une session Stripe Checkout expire après 24 h
REFUND_REASON = "Cours remboursé"


def _utcnow() -> datetime:
    return datetime.now(UTC)


# ---------- Ouverture du paiement ----------


async def start_checkout(db: AsyncSession, user: User, course_id: uuid.UUID, body: CheckoutIn) -> CheckoutOut:
    if not body.withdrawal_waiver:
        raise ApiError(
            "withdrawal_waiver_required",
            422,
            "Cochez la case : l'accès immédiat au cours vaut renonciation au délai de rétractation.",
            errors=[{"field": "withdrawalWaiver", "message": "Case obligatoire."}],
        )
    course = await db.get(Course, course_id)
    if course is None or course.status is not CourseStatus.PUBLISHED:
        raise not_found("Cours")
    if not course.price_cents:
        raise validation_error("Ce cours est gratuit : inscrivez-vous directement.", "courseId")
    enrollment = await find_enrollment(db, user, course.id)
    if enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE:
        raise ApiError("conflict", 409, "Vous êtes déjà inscrit à ce cours.")

    settings = get_settings()
    front = settings.frontend_url.rstrip("/")
    payment_id = new_id()
    session = await get_gateway().create_checkout(
        CheckoutRequest(
            reference=str(payment_id),
            user_id=str(user.id),
            course_id=str(course.id),
            email=user.email,
            title=course.title,
            amount_cents=course.price_cents,
            currency=course.currency,
            tax_code=course.stripe_tax_code or settings.stripe_default_tax_code,
            success_url=f"{front}/courses/{course.slug}?checkout=success",
            cancel_url=f"{front}/courses/{course.slug}?checkout=cancelled",
        )
    )
    db.add(
        Payment(
            id=payment_id,
            user_id=user.id,
            course_id=course.id,
            amount_cents=course.price_cents,
            currency=course.currency,
            stripe_session_id=session.id,
            withdrawal_waived_at=_utcnow(),
        )
    )
    await db.flush()
    return CheckoutOut(checkout_url=session.url, session_id=session.id)


# ---------- Événements Stripe ----------


async def handle_event(db: AsyncSession, notifier: Notifier, event: dict[str, Any]) -> None:
    """Traite un événement vérifié. Rejouer un événement ne change rien (idempotent)."""
    kind = event.get("type")
    obj = (event.get("data") or {}).get("object") or {}
    if kind in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        if obj.get("payment_status") == "paid":
            await confirm_payment(db, notifier, obj)
    elif kind == "checkout.session.expired":
        await db.execute(
            delete(Payment).where(
                Payment.stripe_session_id == obj.get("id"), Payment.status == PaymentStatus.PENDING
            )
        )
    elif kind == "charge.refunded":
        if not obj.get("refunded"):
            log.info("Remboursement partiel ignoré (charge %s)", obj.get("id"))
            return
        payment = await db.scalar(
            select(Payment)
            .where(Payment.stripe_payment_intent_id == obj.get("payment_intent"))
            .with_for_update()
        )
        if payment is None:
            log.warning("charge.refunded sans paiement connu (payment_intent %s)", obj.get("payment_intent"))
            return
        await apply_refund(db, notifier, payment)


async def confirm_payment(db: AsyncSession, notifier: Notifier, session: dict[str, Any]) -> None:
    payment = await db.scalar(
        select(Payment).where(Payment.stripe_session_id == session["id"]).with_for_update()
    )
    if payment is None:
        payment = await _payment_from_metadata(db, session)
        if payment is None:
            return
    if payment.status is not PaymentStatus.PENDING:
        return  # déjà traité

    amount = int(session.get("amount_total") or payment.amount_cents)
    tax = int((session.get("total_details") or {}).get("amount_tax") or 0)
    address = (session.get("customer_details") or {}).get("address") or {}
    payment.status = PaymentStatus.PAID
    payment.amount_cents = amount
    payment.tax_cents = min(tax, amount)
    payment.currency = str(session.get("currency") or payment.currency).upper()
    payment.country = address.get("country")
    payment.stripe_payment_intent_id = session.get("payment_intent")
    payment.paid_at = _utcnow()

    # Une seule inscription par apprenant et par cours ; réactivée après un remboursement.
    await db.execute(
        insert(Enrollment)
        .values(id=new_id(), user_id=payment.user_id, course_id=payment.course_id)
        .on_conflict_do_nothing(index_elements=[Enrollment.user_id, Enrollment.course_id])
    )
    await db.execute(
        update(Enrollment)
        .where(
            Enrollment.user_id == payment.user_id,
            Enrollment.course_id == payment.course_id,
            Enrollment.status == EnrollmentStatus.REVOKED,
        )
        .values(status=EnrollmentStatus.ACTIVE, revoked_at=None, last_activity_at=_utcnow())
    )
    await db.flush()
    user = await db.get(User, payment.user_id)
    course = await db.get(Course, payment.course_id)
    if user is not None and course is not None:
        await notifier.send(
            user,
            kind=NotificationKind.SUCCESS,
            title="Paiement confirmé",
            message=f"Vous êtes inscrit au cours « {course.title} ». Bonne formation !",
            link=f"/courses/{course.slug}",
        )


async def _payment_from_metadata(db: AsyncSession, session: dict[str, Any]) -> Payment | None:
    """Session payée sans ligne locale (échec après l'ouverture chez Stripe) : recréée."""
    metadata = session.get("metadata") or {}
    try:
        payment_id = uuid.UUID(metadata["payment_id"])
        user_id = uuid.UUID(metadata["user_id"])
        course_id = uuid.UUID(metadata["course_id"])
    except (KeyError, ValueError):
        log.warning("Session Stripe %s sans métadonnées LearnHub : ignorée", session.get("id"))
        return None
    if await db.get(User, user_id) is None or await db.get(Course, course_id) is None:
        log.warning("Session Stripe %s : utilisateur ou cours inconnu", session.get("id"))
        return None
    created = session.get("created")
    payment = Payment(
        id=payment_id,
        user_id=user_id,
        course_id=course_id,
        amount_cents=int(session.get("amount_total") or 0),
        stripe_session_id=session["id"],
        # La case est obligatoire avant toute session : sa date est au plus tard celle de la session.
        withdrawal_waived_at=datetime.fromtimestamp(created, UTC) if created else _utcnow(),
    )
    db.add(payment)
    await db.flush()
    return payment


async def apply_refund(db: AsyncSession, notifier: Notifier, payment: Payment) -> None:
    if payment.status is not PaymentStatus.PAID:
        return  # déjà remboursé, ou jamais payé
    now = _utcnow()
    payment.status = PaymentStatus.REFUNDED
    payment.refunded_at = now
    scope = (Enrollment.user_id == payment.user_id, Enrollment.course_id == payment.course_id)
    await db.execute(
        update(Enrollment)
        .where(*scope, Enrollment.status == EnrollmentStatus.ACTIVE)
        .values(status=EnrollmentStatus.REVOKED, revoked_at=now)
    )
    await db.execute(
        update(Certificate)
        .where(
            Certificate.user_id == payment.user_id,
            Certificate.course_id == payment.course_id,
            Certificate.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    course = await db.get(Course, payment.course_id)
    hidden = await db.execute(
        update(CourseReview)
        .where(
            CourseReview.user_id == payment.user_id,
            CourseReview.course_id == payment.course_id,
            CourseReview.hidden_at.is_(None),
        )
        .values(hidden_at=now, hidden_by=None, hidden_reason=REFUND_REASON)
        .returning(CourseReview.id)
    )
    if course is not None and hidden.first() is not None:
        await refresh_course_rating(db, course)
    audit(db, None, "payment.refunded", "payment", payment.id, amount_cents=payment.amount_cents)
    await db.flush()
    user = await db.get(User, payment.user_id)
    if user is not None and course is not None:
        await notifier.send(
            user,
            kind=NotificationKind.INFO,
            title="Remboursement effectué",
            message=f"Votre achat du cours « {course.title} » a été remboursé ; l'accès au cours est retiré.",
        )


async def purge_pending(db: AsyncSession) -> int:
    """Sessions jamais payées (abandonnées ou expirées sans webhook) : supprimées après 48 h."""
    result = await db.execute(
        delete(Payment)
        .where(Payment.status == PaymentStatus.PENDING, Payment.created_at < _utcnow() - PENDING_TTL)
        .returning(Payment.id)
    )
    return len(result.all())


# ---------- Paiement simulé (développement et tests) ----------


async def complete_simulated(db: AsyncSession, notifier: Notifier, session_id: str) -> Course:
    """Valide une session simulée comme le ferait le webhook ; TVA française (20 %) incluse."""
    payment = await db.scalar(select(Payment).where(Payment.stripe_session_id == session_id))
    if payment is None:
        raise not_found("Paiement")
    course = await db.get(Course, payment.course_id)
    if course is None:
        raise not_found("Cours")
    amount = payment.amount_cents
    await confirm_payment(
        db,
        notifier,
        {
            "id": session_id,
            "payment_status": "paid",
            "amount_total": amount,
            "currency": payment.currency.lower(),
            "total_details": {"amount_tax": round(amount * 20 / 120)},
            "customer_details": {"address": {"country": "FR"}},
            "payment_intent": f"pi_simulated_{payment.id.hex}",
        },
    )
    return course


# ---------- Administration ----------


def _admin_out(payment: Payment, user: User, course: Course) -> AdminPaymentOut:
    return AdminPaymentOut(
        id=payment.id,
        user=PaymentUserOut(
            id=user.id, first_name=user.first_name, last_name=user.last_name, email=user.email
        ),
        course=PaymentCourseOut(id=course.id, slug=course.slug, title=course.title),
        amount_cents=payment.amount_cents,
        tax_cents=payment.tax_cents,
        currency=payment.currency,
        country=payment.country,
        status="refunded" if payment.status is PaymentStatus.REFUNDED else "paid",
        paid_at=payment.paid_at or payment.created_at,
        refunded_at=payment.refunded_at,
        refund_requested_at=payment.refund_requested_at,
        withdrawal_waived_at=payment.withdrawal_waived_at,
    )


async def list_payments(
    db: AsyncSession, *, status: Literal["paid", "refunded", "all"], q: str | None, cursor: str | None
) -> AdminPaymentPage:
    """Paiements payés ou remboursés, les plus récents d'abord ; `q` : apprenant, e-mail ou cours."""
    stmt = (
        select(Payment, User, Course)
        .join(User, User.id == Payment.user_id)
        .join(Course, Course.id == Payment.course_id)
        .where(Payment.paid_at.is_not(None))
    )
    if status == "paid":
        stmt = stmt.where(Payment.status == PaymentStatus.PAID)
    elif status == "refunded":
        stmt = stmt.where(Payment.status == PaymentStatus.REFUNDED)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                User.first_name.ilike(pattern),
                User.last_name.ilike(pattern),
                User.email.ilike(pattern),
                Course.title.ilike(pattern),
            )
        )
    if cursor:
        moment, payment_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(Payment.paid_at < moment, (Payment.paid_at == moment) & (Payment.id < payment_id))
        )
    rows = (
        await db.execute(stmt.order_by(Payment.paid_at.desc(), Payment.id.desc()).limit(PAGE_SIZE + 1))
    ).all()
    more = len(rows) > PAGE_SIZE
    rows = rows[:PAGE_SIZE]
    last = rows[-1][0] if rows else None
    return AdminPaymentPage(
        items=[_admin_out(payment, user, course) for payment, user, course in rows],
        next_cursor=encode_cursor(last.paid_at, last.id) if more and last and last.paid_at else None,
    )


async def request_refund(
    db: AsyncSession, notifier: Notifier, admin: User, payment_id: uuid.UUID, body: RefundIn
) -> AdminPaymentOut:
    payment = await db.scalar(select(Payment).where(Payment.id == payment_id).with_for_update())
    if payment is None or payment.status is PaymentStatus.PENDING:
        raise not_found("Paiement")
    if payment.status is PaymentStatus.REFUNDED:
        raise ApiError("conflict", 409, "Ce paiement est déjà remboursé.")
    if payment.refund_requested_at is not None:
        raise ApiError(
            "conflict", 409, "Le remboursement est déjà demandé ; Stripe doit encore le confirmer."
        )
    if payment.stripe_payment_intent_id is None:
        raise ApiError("conflict", 409, "Paiement sans référence Stripe : remboursez-le depuis Stripe.")
    gateway = get_gateway()
    await gateway.refund(payment.stripe_payment_intent_id, reference=str(payment.id), reason=body.reason)
    payment.refund_requested_at = _utcnow()
    audit(
        db,
        admin.id,
        "payment.refund",
        "payment",
        payment.id,
        reason=body.reason,
        amount_cents=payment.amount_cents,
    )
    if gateway.simulated:
        await apply_refund(db, notifier, payment)
    await db.flush()
    user = await db.get(User, payment.user_id)
    course = await db.get(Course, payment.course_id)
    if user is None or course is None:
        raise not_found("Paiement")
    return _admin_out(payment, user, course)
