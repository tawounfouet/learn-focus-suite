"""Revenus hors taxes : montant TTC moins la TVA des paiements payés (remboursés exclus)."""

import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.payments.models import Payment, PaymentStatus

NET = func.sum(Payment.amount_cents - Payment.tax_cents)
PAID = Payment.status == PaymentStatus.PAID


async def revenue_total(db: AsyncSession, *where: ColumnElement[bool]) -> int:
    return int(await db.scalar(select(func.coalesce(NET, 0)).where(PAID, *where)) or 0)


async def revenue_by_course(
    db: AsyncSession, course_ids: list[uuid.UUID] | None = None
) -> dict[uuid.UUID, int]:
    stmt = select(Payment.course_id, NET).where(PAID).group_by(Payment.course_id)
    if course_ids is not None:
        if not course_ids:
            return {}
        stmt = stmt.where(Payment.course_id.in_(course_ids))
    return {course_id: int(total) for course_id, total in (await db.execute(stmt)).all()}


async def monthly_revenue(
    db: AsyncSession, zone: ZoneInfo, since: datetime, *where: ColumnElement[bool]
) -> dict[str, int]:
    """Revenu par mois local du paiement, depuis `since`."""
    month = func.to_char(func.timezone(zone.key, Payment.paid_at), "YYYY-MM")
    rows = await db.execute(
        select(month, NET).where(PAID, Payment.paid_at >= since, *where).group_by(text("1"))
    )
    return {key: int(total) for key, total in rows.all()}
