"""Jalon J2, lot 6 : notifications in-app et e-mails (R14), tableau de bord apprenant."""

import secrets
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.mail import MemoryMailer
from app.modules.catalog.models import Course, Lesson, Module
from app.modules.identity.models import User
from app.modules.learning.models import ActivityDaily
from app.modules.learning.service import learner_dashboard
from app.modules.notifications.models import Notification
from app.modules.notifications.service import purge_old
from app.scripts.seed import seed_database
from tests.helpers import csrf, login, register

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
LEARNER = "marie.dupont@example.com"
INSTRUCTOR = "jean.martin@example.com"  # formateur de python-data-science
COURSE = "python-data-science"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _enroll(client: httpx.AsyncClient, headers: dict[str, str], slug: str = COURSE) -> str:
    course_id: str = (await client.get(f"/api/v1/courses/{slug}")).json()["course"]["id"]
    response = await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    assert response.status_code in (200, 201), response.text
    return course_id


async def _lessons(db: AsyncSession, slug: str = COURSE) -> list[Lesson]:
    course_id = await db.scalar(select(Course.id).where(Course.slug == slug))
    return list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )


async def _complete(
    client: httpx.AsyncClient, headers: dict[str, str], lesson: Lesson, completed: bool = True
) -> dict[str, Any]:
    response = await client.put(
        f"/api/v1/me/courses/{COURSE}/lessons/{lesson.id}/completion",
        json={"completed": completed},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


async def _notifications(client: httpx.AsyncClient) -> dict[str, Any]:
    response = await client.get("/api/v1/me/notifications")
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def _titles(page: dict[str, Any]) -> list[str]:
    return [item["title"] for item in page["items"]]


# ---------- Notifications ----------


@pytest.mark.usefixtures("seeded")
async def test_enrollment_notifies_and_read_state_is_tracked(client: httpx.AsyncClient) -> None:
    headers = await _as(client, LEARNER)
    page = await _notifications(client)
    assert _titles(page) == ["Bienvenue sur LearnHub"]
    assert page["unreadCount"] == 1

    await _enroll(client, headers)
    await _enroll(client, headers)  # déjà inscrite : pas de seconde notification
    page = await _notifications(client)
    assert _titles(page) == ["Inscription confirmée", "Bienvenue sur LearnHub"]  # plus récente d'abord
    first = page["items"][0]
    assert first["kind"] == "success"
    assert first["link"] == f"/courses/{COURSE}"
    assert first["read"] is False
    assert page["unreadCount"] == 2

    assert (
        await client.post(f"/api/v1/notifications/{first['id']}/read", headers=headers)
    ).status_code == 204
    page = await _notifications(client)
    assert page["items"][0]["read"] is True
    assert page["unreadCount"] == 1
    assert (await client.post("/api/v1/me/notifications/read-all", headers=headers)).status_code == 204
    assert (await _notifications(client))["unreadCount"] == 0

    # La notification d'un autre utilisateur n'existe pas pour lui.
    other = await _as(client, INSTRUCTOR)
    response = await client.post(f"/api/v1/notifications/{first['id']}/read", headers=other)
    assert response.status_code == 404


async def test_registration_welcomes_the_new_user(client: httpx.AsyncClient) -> None:
    await register(client, email="nouvel.apprenant@example.com")
    page = await _notifications(client)
    assert _titles(page) == ["Bienvenue sur LearnHub"]
    assert page["items"][0]["link"] == "/catalog"


@pytest.mark.usefixtures("seeded")
async def test_reply_notifies_the_author_by_email_when_allowed(
    client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer
) -> None:
    lesson = (await _lessons(db))[1]
    learner = await _as(client, LEARNER)
    await _enroll(client, learner)
    root = (
        await client.post(
            f"/api/v1/lessons/{lesson.id}/comments", json={"body": "Ma question"}, headers=learner
        )
    ).json()
    # Le formateur est prévenu d'une nouvelle question (in-app seulement).
    instructor = await _as(client, INSTRUCTOR)
    assert "Nouveau commentaire sur votre cours" in _titles(await _notifications(client))
    assert not mailer.outbox

    reply = await client.post(
        f"/api/v1/lessons/{lesson.id}/comments",
        json={"body": "Voici la réponse", "parentId": root["id"]},
        headers=instructor,
    )
    assert reply.status_code == 201
    await _as(client, LEARNER)
    notification = (await _notifications(client))["items"][0]
    assert notification["title"] == "Nouvelle réponse à votre commentaire"
    assert notification["link"] == f"/courses/{COURSE}/learn/{lesson.id}"
    # E-mail : préférence « Mises à jour des cours » activée par défaut (R14).
    [mail] = mailer.outbox
    assert mail.to == LEARNER
    assert mail.subject == "Nouvelle réponse à votre commentaire"
    assert f"/courses/{COURSE}/learn/{lesson.id}" in mail.text
    assert "/settings" in mail.text

    # Préférence désactivée : la notification in-app reste, l'e-mail ne part pas.
    learner = await _as(client, LEARNER)
    prefs = {"courseUpdates": False, "learningReminders": True, "promotions": False, "newsletter": False}
    assert (await client.put("/api/v1/me/preferences", json=prefs, headers=learner)).status_code == 200
    instructor = await _as(client, INSTRUCTOR)
    await client.post(
        f"/api/v1/lessons/{lesson.id}/comments",
        json={"body": "Et un complément", "parentId": root["id"]},
        headers=instructor,
    )
    assert len(mailer.outbox) == 1
    await _as(client, LEARNER)
    assert _titles(await _notifications(client)).count("Nouvelle réponse à votre commentaire") == 2

    # Répondre à son propre commentaire ne notifie personne.
    learner = await _as(client, LEARNER)
    before = await db.scalar(select(func.count()).select_from(Notification))
    await client.post(
        f"/api/v1/lessons/{lesson.id}/comments",
        json={"body": "Merci !", "parentId": root["id"]},
        headers=learner,
    )
    assert await db.scalar(select(func.count()).select_from(Notification)) == before


@pytest.mark.usefixtures("seeded")
async def test_certificate_is_announced_once(
    client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer
) -> None:
    lessons = await _lessons(db)
    headers = await _as(client, LEARNER)
    await _enroll(client, headers)
    for lesson in lessons:
        result = await _complete(client, headers, lesson)
    page = await _notifications(client)
    assert page["items"][0]["title"] == "Certificat obtenu"
    assert page["items"][0]["link"] == f"/certificates/{result['certificateId']}"
    assert [m.subject for m in mailer.outbox] == ["Certificat obtenu"]

    # Décocher puis recocher : même certificat (R6), pas de seconde annonce.
    await _complete(client, headers, lessons[2], completed=False)
    assert (await _complete(client, headers, lessons[2]))["courseCompleted"] is True
    assert _titles(await _notifications(client)).count("Certificat obtenu") == 1
    assert len(mailer.outbox) == 1


@pytest.mark.usefixtures("seeded")
async def test_instructor_hears_of_new_reviews_only(client: httpx.AsyncClient) -> None:
    learner = await _as(client, LEARNER)
    await _enroll(client, learner)
    for rating in (4, 5):  # création puis modification
        response = await client.put(
            f"/api/v1/courses/{COURSE}/reviews/me", json={"rating": rating, "body": ""}, headers=learner
        )
        assert response.status_code == 200
    await _as(client, INSTRUCTOR)
    reviews = [
        i for i in (await _notifications(client))["items"] if i["title"] == "Nouvel avis sur votre cours"
    ]
    assert len(reviews) == 1
    assert "4/5" in reviews[0]["message"]


@pytest.mark.usefixtures("seeded")
async def test_notifications_are_paginated_exported_and_purged(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    user = await db.scalar(select(User).where(User.email == LEARNER))
    assert user is not None
    now = datetime.now(ZoneInfo("UTC"))
    for index in range(60):
        db.add(
            Notification(
                user_id=user.id,
                kind="info",
                title=f"Info {index}",
                message="…",
                created_at=now - timedelta(minutes=index + 1),
                read_at=now - timedelta(days=200) if index >= 55 else None,
            )
        )
    await db.commit()
    await _as(client, LEARNER)
    first = await _notifications(client)
    assert len(first["items"]) == 50
    assert first["unreadCount"] == 56  # 55 non lues + la bienvenue
    second = (await client.get("/api/v1/me/notifications", params={"cursor": first["nextCursor"]})).json()
    assert len(second["items"]) == 11
    assert second["nextCursor"] is None
    assert {i["id"] for i in first["items"]}.isdisjoint({i["id"] for i in second["items"]})

    export = (await client.get("/api/v1/me/export")).json()
    assert len(export["notifications"]) == 61

    # Les notifications lues depuis plus de 6 mois sont purgées.
    assert await purge_old(db) == 5
    await db.commit()
    assert (await _notifications(client))["unreadCount"] == 56


# ---------- Tableau de bord ----------


@pytest.mark.usefixtures("seeded")
async def test_dashboard_reflects_progress_and_activity(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, LEARNER)
    empty = (await client.get("/api/v1/me/dashboard")).json()
    assert empty["overview"] == {
        "inProgress": 0,
        "completed": 0,
        "averageProgress": 0,
        "minutesThisMonth": 0,
        "minutesTrend": None,
        "streak": 0,
        "certificates": 0,
    }
    assert len(empty["monthlyHours"]) == 6
    assert all(m["hours"] == 0 for m in empty["monthlyHours"])

    lessons = await _lessons(db)
    await _enroll(client, headers)
    await _complete(client, headers, lessons[0])
    data = (await client.get("/api/v1/me/dashboard")).json()
    overview = data["overview"]
    assert overview["inProgress"] == 1
    assert overview["averageProgress"] == round(100 / len(lessons))
    assert overview["minutesThisMonth"] == lessons[0].duration_min
    assert overview["streak"] == 1
    today = datetime.now(ZoneInfo("Europe/Paris")).date()
    assert data["monthlyHours"][-1]["month"] == today.strftime("%Y-%m")
    assert data["monthlyHours"][-1]["hours"] == round(lessons[0].duration_min / 60, 1)


async def test_dashboard_months_trend_and_timezone(db: AsyncSession) -> None:
    user = User(email="fuseau@example.com", first_name="Ana", last_name="Lopez", timezone="America/New_York")
    db.add(user)
    await db.flush()
    # 15 mars 2026, 3 h à Paris = 14 mars au soir à New York.
    now = datetime(2026, 3, 15, 2, 0, tzinfo=ZoneInfo("UTC"))
    days = {
        date(2026, 3, 1): 60,
        date(2026, 3, 14): 30,  # aujourd'hui (local)
        date(2026, 3, 15): 600,  # demain en local : ignoré
        date(2026, 2, 10): 45,  # même période du mois précédent
        date(2026, 2, 20): 999,  # au-delà du 14 : hors comparaison
        date(2025, 10, 5): 90,  # six mois glissants : octobre inclus
        date(2025, 9, 30): 120,  # septembre : hors fenêtre
    }
    for day, minutes in days.items():
        db.add(ActivityDaily(user_id=user.id, day=day, minutes=minutes))
    await db.flush()

    data = await learner_dashboard(db, user, now)
    assert data.overview.minutes_this_month == 90
    assert data.overview.minutes_trend == 100  # 90 contre 45
    assert data.overview.streak == 1
    months = [(m.month, m.hours) for m in data.monthly_hours]
    assert months == [
        ("2025-10", 1.5),
        ("2025-11", 0.0),
        ("2025-12", 0.0),
        ("2026-01", 0.0),
        ("2026-02", 17.4),
        ("2026-03", 1.5),
    ]
    await db.rollback()
