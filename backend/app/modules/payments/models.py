"""Table des paiements (docs/DATA_MODEL.md, section « Argent et traçabilité »)."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CHAR, CheckConstraint, ForeignKey, Index, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.ids import new_id
from app.core.types import pg_enum


class PaymentStatus(StrEnum):
    PENDING = "pending"  # session Stripe Checkout ouverte, pas encore payée
    PAID = "paid"
    REFUNDED = "refunded"


class Payment(Base):
    """Achat d'un cours. Créé `pending` à l'ouverture du paiement (montant attendu, date de la
    renonciation au délai de rétractation), puis `paid` par le webhook, avec le montant réel."""

    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="RESTRICT"))
    amount_cents: Mapped[int] = mapped_column(Integer)  # TTC
    tax_cents: Mapped[int] = mapped_column(Integer, server_default="0")
    currency: Mapped[str] = mapped_column(CHAR(3), server_default="EUR")
    country: Mapped[str | None] = mapped_column(CHAR(2))
    status: Mapped[PaymentStatus] = mapped_column(
        pg_enum(PaymentStatus, "payment_status"), server_default=PaymentStatus.PENDING.value
    )
    stripe_session_id: Mapped[str] = mapped_column(Text, unique=True)
    stripe_payment_intent_id: Mapped[str | None] = mapped_column(Text, unique=True)
    withdrawal_waived_at: Mapped[datetime]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    paid_at: Mapped[datetime | None]
    refunded_at: Mapped[datetime | None]
    # Remboursement demandé par un admin, en attente du webhook charge.refunded.
    refund_requested_at: Mapped[datetime | None]

    __table_args__ = (
        CheckConstraint("amount_cents >= 0", name="amount_positive"),
        CheckConstraint("tax_cents BETWEEN 0 AND amount_cents", name="tax_within_amount"),
        CheckConstraint("status <> 'paid' OR paid_at IS NOT NULL", name="paid_has_date"),
        CheckConstraint("status <> 'refunded' OR refunded_at IS NOT NULL", name="refunded_has_date"),
        Index(None, "course_id", "paid_at"),
    )
