"""Jalon J3, lot 6 : tableaux de bord et statistiques du formateur et de l'admin, rapports."""

import secrets
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.months import month_keys, previous_period, trend_pct
from app.modules.catalog.models import Course
from app.modules.payments.models import Payment, PaymentStatus
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
ADMIN = "camille.laurent@example.com"
LEARNER = "marie.dupont@example.com"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _net_revenue(db: AsyncSession, slug: str) -> int:
    return int(
        await db.scalar(
            select(func.sum(Payment.amount_cents - Payment.tax_cents))
            .join(Course, Course.id == Payment.course_id)
            .where(Course.slug == slug, Payment.status == PaymentStatus.PAID)
        )
        or 0
    )


def _this_month() -> str:
    return datetime.now(UTC).astimezone(ZoneInfo("Europe/Paris")).strftime("%Y-%m")


@pytest.mark.usefixtures("seeded")
async def test_instructor_dashboard(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # Une question d'un apprenant de démonstration sur un cours de Jean.
    learner = await _as(client, "apprenant.demo04@example.com")
    python = (await client.get("/api/v1/courses/python-data-science")).json()
    await client.post(
        f"/api/v1/lessons/{python['lessonIds'][1]}/comments", json={"body": "Une question ?"}, headers=learner
    )

    await _as(client, LEARNER)
    assert (await client.get("/api/v1/instructor/dashboard")).status_code == 403
    await _as(client, INSTRUCTOR)
    data = (await client.get("/api/v1/instructor/dashboard")).json()
    overview = data["overview"]
    assert overview["totalCourses"] == 4  # deux publiés, un brouillon, un en révision
    assert overview["publishedCourses"] == 2
    assert overview["totalLearners"] == 10
    assert overview["activeLearners"] == 10
    assert overview["completionRate"] == 0
    # Achats de démonstration : revenu hors taxes du cours payant de Jean (ML).
    ml_net = await _net_revenue(db, "ml-fondamentaux")
    assert ml_net > 0
    assert overview["revenueCents"] == ml_net
    assert sum(m["revenueCents"] for m in data["monthly"]) == ml_net
    assert 4.0 <= overview["averageRating"] <= 5.0
    assert [m["month"] for m in data["monthly"]][-1] == _this_month()
    assert len(data["monthly"]) == 6
    # Inscriptions de démonstration datées de quelques semaines : toutes dans les 6 derniers mois.
    assert sum(m["enrollments"] for m in data["monthly"]) == 20
    assert {c["course"]["slug"] for c in data["courses"]} == {"python-data-science", "ml-fondamentaux"}
    [comment] = data["recentComments"]
    assert comment["body"] == "Une question ?"
    assert comment["lesson"]["courseId"] == python["course"]["id"]


@pytest.mark.usefixtures("seeded")
async def test_instructor_analytics(client: httpx.AsyncClient) -> None:
    await _as(client, INSTRUCTOR)
    assert (await client.get("/api/v1/instructor/analytics", params={"months": 5})).status_code == 422
    response = await client.get("/api/v1/instructor/analytics", params={"months": 3})
    data = response.json()
    assert len(data["monthly"]) == 3
    assert data["totals"]["enrollments"] == 20
    assert data["totals"]["completions"] == 0
    assert data["totals"]["revenueCents"] == sum(m["revenueCents"] for m in data["monthly"])
    assert [b["label"] for b in data["distribution"]] == [
        "0–24 %",
        "25–49 %",
        "50–74 %",
        "75–99 %",
        "Terminé",
    ]
    assert [b["count"] for b in data["distribution"]] == [20, 0, 0, 0, 0]
    python = next(c for c in data["perCourse"] if c["title"] == "Python pour la data science")
    assert python == {
        "id": python["id"],
        "title": "Python pour la data science",
        "learners": 10,
        "completionRate": 0,
        "rating": 4.8,
        "revenueCents": 0,
    }


@pytest.mark.usefixtures("seeded")
async def test_admin_dashboard_and_reports(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _as(client, INSTRUCTOR)
    assert (await client.get("/api/v1/admin/dashboard")).status_code == 403
    await _as(client, ADMIN)
    data = (await client.get("/api/v1/admin/dashboard")).json()
    overview = data["overview"]
    assert overview["totalUsers"] == 19  # 3 comptes, 6 formateurs, 10 apprenants de démonstration
    assert overview["newUsersThisMonth"] == 19
    assert overview["newUsersTrend"] is None
    assert overview["publishedCourses"] == 8
    assert overview["pendingReviews"] == 1
    total = int(
        await db.scalar(
            select(func.sum(Payment.amount_cents - Payment.tax_cents)).where(
                Payment.status == PaymentStatus.PAID
            )
        )
        or 0
    )
    assert total > 0
    assert overview["revenueTotalCents"] == total
    assert overview["revenueThisMonthCents"] == 0  # achats de démonstration datés de deux mois
    assert data["monthly"][-1] == {"month": _this_month(), "revenueCents": 0, "newUsers": 19}
    assert sum(m["revenueCents"] for m in data["monthly"]) == total
    assert len(data["recentUsers"]) == 5
    assert all("@" in u["email"] for u in data["recentUsers"])
    assert len(data["latestCourses"]) == 5

    reports = (await client.get("/api/v1/admin/reports", params={"months": 12})).json()
    assert len(reports["monthly"]) == 12
    assert sum(m["enrollments"] for m in reports["monthly"]) == 80
    assert reports["monthly"][-1]["newUsers"] == 19
    assert len(reports["perCourse"]) == 8
    assert all(c["learners"] == 10 for c in reports["perCourse"])
    assert reports["perCourse"][0]["instructor"]
    assert sum(c["revenueCents"] for c in reports["perCourse"]) == total
    assert sum(m["revenueCents"] for m in reports["monthly"]) == total


def test_month_helpers() -> None:
    assert month_keys(date(2027, 2, 10), 4) == ["2026-11", "2026-12", "2027-01", "2027-02"]
    assert trend_pct(15, 10) == 50
    assert trend_pct(5, 10) == -50
    assert trend_pct(3, 0) is None
    zone = ZoneInfo("Europe/Paris")
    # 31 mars : la même période de février s'arrête au 28.
    current, prev_start, prev_end = previous_period(datetime(2027, 3, 31, 12, tzinfo=UTC), zone)
    assert current == datetime(2027, 3, 1, tzinfo=zone)
    assert prev_start == datetime(2027, 2, 1, tzinfo=zone)
    assert prev_end.date() == date(2027, 2, 28)


@pytest.mark.usefixtures("seeded")
async def test_report_amounts_and_instructor_payouts(client: httpx.AsyncClient, db: AsyncSession) -> None:
    """Brut TTC, TVA, remboursements et net par mois ; base du reversement par formateur."""
    course = await db.scalar(select(Course).where(Course.slug == "ml-fondamentaux"))
    assert course is not None
    assert course.price_cents
    # Ce mois-ci : un achat de démonstration (daté de deux mois) remboursé, et une nouvelle vente.
    refunded = await db.scalar(
        select(Payment).where(Payment.course_id == course.id).order_by(Payment.paid_at).limit(1)
    )
    assert refunded is not None
    now = datetime.now(UTC)
    refunded.status, refunded.refunded_at = PaymentStatus.REFUNDED, now
    buyer = refunded.user_id
    db.add(
        Payment(
            user_id=buyer,
            course_id=course.id,
            amount_cents=6000,
            tax_cents=1000,
            country="BE",
            status=PaymentStatus.PAID,
            stripe_session_id="cs_test_report",
            withdrawal_waived_at=now,
            paid_at=now,
        )
    )
    await db.commit()

    await _as(client, ADMIN)
    data = (await client.get("/api/v1/admin/reports", params={"months": 6})).json()
    current = data["monthly"][-1]
    refund_net = refunded.amount_cents - refunded.tax_cents
    assert current["money"] == {
        "month": _this_month(),
        "sales": 1,
        "grossCents": 6000,
        "taxCents": 1000,
        "refunds": 1,
        "refundsCents": refunded.amount_cents,
        "netCents": 5000 - refund_net,
    }
    assert current["revenueCents"] == current["money"]["netCents"]

    # Sur la période : ventes de démonstration comprises ; la somme des nets égale les paiements payés.
    still_paid = int(
        await db.scalar(
            select(func.sum(Payment.amount_cents - Payment.tax_cents)).where(
                Payment.status == PaymentStatus.PAID
            )
        )
        or 0
    )
    totals = data["totals"]
    assert totals["netCents"] == still_paid == sum(m["money"]["netCents"] for m in data["monthly"])
    assert totals["sales"] == 31
    assert totals["refunds"] == 1
    assert totals["grossCents"] == sum(m["money"]["grossCents"] for m in data["monthly"])

    # Reversements : Jean (cours ML) en tête de ses ventes ; mois par mois, total de la période.
    jean = next(p for p in data["perInstructor"] if p["email"] == INSTRUCTOR)
    assert [m["month"] for m in jean["monthly"]] == [m["month"] for m in data["monthly"]]
    assert jean["monthly"][-1]["netCents"] == 5000 - refund_net
    jean_paid = int(
        await db.scalar(
            select(func.sum(Payment.amount_cents - Payment.tax_cents))
            .join(Course, Course.id == Payment.course_id)
            .where(Course.instructor_id == course.instructor_id, Payment.status == PaymentStatus.PAID)
        )
        or 0
    )
    assert jean["total"]["netCents"] == jean_paid
    assert sum(p["total"]["netCents"] for p in data["perInstructor"]) == still_paid
    nets = [p["total"]["netCents"] for p in data["perInstructor"]]
    assert nets == sorted(nets, reverse=True)

    # Tableau de bord : même définition du mois en cours (ventes moins remboursements).
    overview = (await client.get("/api/v1/admin/dashboard")).json()["overview"]
    assert overview["revenueThisMonthCents"] == 5000 - refund_net
    assert overview["revenueTotalCents"] == still_paid
