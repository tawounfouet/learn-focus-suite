"""Chiffres des paiements.

- Revenu hors taxes d'un paiement : montant TTC moins la TVA.
- Totaux (`revenue_total`, `revenue_by_course`) : paiements encore payés, remboursés exclus.
- Par mois (`monthly_breakdown`, `monthly_revenue`) : comptabilité de trésorerie. Un paiement compte
  au mois où il est encaissé ; un remboursement est déduit au mois où il a lieu. Le net d'un mois vaut
  le hors taxes encaissé moins le hors taxes remboursé : c'est la base du reversement mensuel aux
  formateurs. Sur toute la durée, la somme des nets égale le total des paiements encore payés.
"""

import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course
from app.modules.payments.models import Payment, PaymentStatus

NET = func.sum(Payment.amount_cents - Payment.tax_cents)
PAID = Payment.status == PaymentStatus.PAID
SETTLED = Payment.status.in_([PaymentStatus.PAID, PaymentStatus.REFUNDED])


@dataclass
class Breakdown:
    sales: int = 0
    gross_cents: int = 0  # TTC encaissé
    tax_cents: int = 0  # TVA de ces ventes
    refunds: int = 0
    refunds_cents: int = 0  # TTC remboursé
    refunds_tax_cents: int = 0

    @property
    def net_cents(self) -> int:
        return (self.gross_cents - self.tax_cents) - (self.refunds_cents - self.refunds_tax_cents)

    def add(self, other: "Breakdown") -> None:
        self.sales += other.sales
        self.gross_cents += other.gross_cents
        self.tax_cents += other.tax_cents
        self.refunds += other.refunds
        self.refunds_cents += other.refunds_cents
        self.refunds_tax_cents += other.refunds_tax_cents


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


def _month(zone: ZoneInfo, column: Any) -> ColumnElement[str]:
    return func.to_char(func.timezone(zone.key, column), "YYYY-MM")


async def breakdown_by(
    db: AsyncSession,
    zone: ZoneInfo,
    since: datetime,
    *where: ColumnElement[bool],
    until: datetime | None = None,
    by_instructor: bool = False,
) -> dict[tuple[uuid.UUID | None, str], Breakdown]:
    """Ventes et remboursements par mois local (et par formateur si demandé), depuis `since`."""
    out: dict[tuple[uuid.UUID | None, str], Breakdown] = defaultdict(Breakdown)
    extra: list[Any] = [Course.instructor_id] if by_instructor else []
    for moment, is_refund in ((Payment.paid_at, False), (Payment.refunded_at, True)):
        month = _month(zone, moment)
        columns: list[Any] = [
            month,
            func.count(),
            func.sum(Payment.amount_cents),
            func.sum(Payment.tax_cents),
        ]
        stmt = (
            select(*columns, *extra)
            .join(Course, Course.id == Payment.course_id)
            .where(SETTLED if not is_refund else Payment.status == PaymentStatus.REFUNDED)
            .where(moment >= since, *where)
        )
        if until is not None:
            stmt = stmt.where(moment <= until)
        stmt = stmt.group_by(month, *extra)
        for row in (await db.execute(stmt)).all():
            key, count, amount, tax = row[0], int(row[1]), int(row[2] or 0), int(row[3] or 0)
            cell = out[(row[4] if by_instructor else None, key)]
            if is_refund:
                cell.refunds, cell.refunds_cents, cell.refunds_tax_cents = count, amount, tax
            else:
                cell.sales, cell.gross_cents, cell.tax_cents = count, amount, tax
    return dict(out)


async def monthly_breakdown(
    db: AsyncSession, zone: ZoneInfo, since: datetime, *where: ColumnElement[bool]
) -> dict[str, Breakdown]:
    return {month: b for (_, month), b in (await breakdown_by(db, zone, since, *where)).items()}


async def monthly_revenue(
    db: AsyncSession, zone: ZoneInfo, since: datetime, *where: ColumnElement[bool]
) -> dict[str, int]:
    """Revenu net hors taxes par mois local, depuis `since`."""
    return {month: b.net_cents for month, b in (await monthly_breakdown(db, zone, since, *where)).items()}


async def net_between(
    db: AsyncSession,
    zone: ZoneInfo,
    start: datetime,
    end: datetime | None = None,
    *where: ColumnElement[bool],
) -> int:
    """Revenu net hors taxes encaissé entre deux instants (ventes moins remboursements)."""
    cells = await breakdown_by(db, zone, start, *where, until=end)
    return sum(b.net_cents for b in cells.values())
