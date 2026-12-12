"""Mois calendaires dans le fuseau d'un utilisateur, pour les séries des tableaux de bord."""

from calendar import monthrange
from datetime import date, datetime, time
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession


def month_start(day: date, back: int = 0) -> date:
    index = day.year * 12 + day.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


def month_keys(today: date, months: int) -> list[str]:
    """Les `months` derniers mois, du plus ancien au mois en cours : « AAAA-MM »."""
    return [month_start(today, back).strftime("%Y-%m") for back in range(months - 1, -1, -1)]


def local_midnight(day: date, zone: ZoneInfo) -> datetime:
    return datetime.combine(day, time.min, tzinfo=zone)


def previous_period(now: datetime, zone: ZoneInfo) -> tuple[datetime, datetime, datetime]:
    """Début du mois en cours, et même période du mois précédent (du 1er au même jour)."""
    today = now.astimezone(zone).date()
    current = local_midnight(today.replace(day=1), zone)
    prev = month_start(today, 1)
    last = monthrange(prev.year, prev.month)[1]
    prev_end = datetime.combine(prev.replace(day=min(today.day, last)), time.max, tzinfo=zone)
    return current, local_midnight(prev, zone), prev_end


def trend_pct(current: int, previous: int) -> int | None:
    """Évolution arrondie, comme la maquette (Math.round) ; null sans base de comparaison."""
    if previous == 0:
        return None
    value = (current - previous) * 100 / previous
    return int(value + 0.5) if value >= 0 else -int(-value + 0.5)


async def monthly_counts(
    db: AsyncSession,
    column: Any,
    zone: ZoneInfo,
    since: datetime,
    *where: ColumnElement[bool],
) -> dict[str, int]:
    """Nombre de lignes par mois local de `column`, depuis `since`."""
    month = func.to_char(func.timezone(zone.key, column), "YYYY-MM")
    rows = await db.execute(select(month, func.count()).where(column >= since, *where).group_by(text("1")))
    return {key: int(count) for key, count in rows.all()}
