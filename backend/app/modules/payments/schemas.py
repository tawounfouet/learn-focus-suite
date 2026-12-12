"""Schémas des paiements (docs/API.md, sections 4 et 5)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field

from app.modules.identity.schemas import CamelModel


class CheckoutIn(CamelModel):
    # Case obligatoire : accès immédiat et renonciation au délai de rétractation.
    withdrawal_waiver: bool = False


class CheckoutOut(CamelModel):
    checkout_url: str
    session_id: str


class PaymentUserOut(CamelModel):
    id: uuid.UUID
    first_name: str
    last_name: str
    email: str


class PaymentCourseOut(CamelModel):
    id: uuid.UUID
    slug: str
    title: str


class AdminPaymentOut(CamelModel):
    id: uuid.UUID
    user: PaymentUserOut
    course: PaymentCourseOut
    amount_cents: int  # TTC
    tax_cents: int
    currency: str
    country: str | None
    status: Literal["paid", "refunded"]
    paid_at: datetime
    refunded_at: datetime | None
    refund_requested_at: datetime | None
    withdrawal_waived_at: datetime


class AdminPaymentPage(CamelModel):
    items: list[AdminPaymentOut]
    next_cursor: str | None


class RefundIn(CamelModel):
    reason: str = Field(min_length=5, max_length=500)
