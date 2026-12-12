"""Jalon J3, lot 5 : apprenants du formateur (R8) et messages."""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.mail import MemoryMailer
from app.modules.catalog.models import Course
from app.modules.identity.models import User
from app.modules.learning.models import Enrollment
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
OTHER_INSTRUCTOR = "anne.richard@example.com"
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


@pytest.mark.usefixtures("seeded")
async def test_students_list_statuses_and_filters(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # Jean a deux cours publiés suivis par les 10 apprenants de démonstration : 20 inscriptions.
    python_id = await db.scalar(select(Course.id).where(Course.slug == "python-data-science"))
    demo01 = await db.scalar(select(User.id).where(User.email == "apprenant.demo01@example.com"))
    demo02 = await db.scalar(select(User.id).where(User.email == "apprenant.demo02@example.com"))
    now = datetime.now(UTC)
    await db.execute(
        update(Enrollment)
        .where(Enrollment.user_id == demo01, Enrollment.course_id == python_id)
        .values(last_activity_at=now - timedelta(days=45))
    )
    await db.execute(
        update(Enrollment)
        .where(Enrollment.user_id == demo02, Enrollment.course_id == python_id)
        .values(completed_at=now - timedelta(days=1))
    )
    await db.commit()

    await _as(client, LEARNER)
    assert (await client.get("/api/v1/instructor/students")).status_code == 403

    await _as(client, INSTRUCTOR)
    page = (await client.get("/api/v1/instructor/students")).json()
    assert len(page["items"]) == 20
    assert page["nextCursor"] is None
    first = page["items"][0]
    assert set(first) >= {
        "enrollmentId",
        "user",
        "course",
        "progress",
        "enrolledAt",
        "lastActivityAt",
        "status",
    }
    assert first["user"]["email"].endswith("@example.com")
    assert page["items"][-1]["user"]["id"] == str(demo01)  # le moins récemment actif en dernier

    async def fetch(params: dict[str, str]) -> list[dict[str, Any]]:
        response = await client.get("/api/v1/instructor/students", params=params)
        items: list[dict[str, Any]] = response.json()["items"]
        return items

    inactive = await fetch({"status": "inactive"})
    assert [r["user"]["id"] for r in inactive] == [str(demo01)]
    completed = await fetch({"status": "completed"})
    assert [r["user"]["id"] for r in completed] == [str(demo02)]
    assert len(await fetch({"status": "active"})) == 18
    assert len(await fetch({"courseId": str(python_id)})) == 10
    found = await fetch({"q": "apprenant.demo01"})
    assert len(found) == 2  # ses deux inscriptions aux cours de Jean
    assert {r["course"]["id"] for r in found} <= {r["course"]["id"] for r in page["items"]}

    # Un autre formateur ne voit pas ces apprenants.
    await _as(client, OTHER_INSTRUCTOR)
    others = (await client.get("/api/v1/instructor/students", params={"courseId": str(python_id)})).json()
    assert others["items"] == []


@pytest.mark.usefixtures("seeded")
async def test_message_to_a_learner(
    client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer
) -> None:
    demo = await db.scalar(select(User.id).where(User.email == "apprenant.demo03@example.com"))
    marie = await db.scalar(select(User.id).where(User.email == LEARNER))
    headers = await _as(client, INSTRUCTOR)
    text = "Bravo pour votre progression ! " + "Continuez ainsi. " * 30
    response = await client.post(
        f"/api/v1/instructor/students/{demo}/messages", json={"body": text}, headers=headers
    )
    assert response.status_code == 202
    [mail] = mailer.outbox
    assert mail.to == "apprenant.demo03@example.com"
    assert mail.subject == "Message de Jean Martin"
    assert text.strip() in mail.text  # texte complet dans l'e-mail

    # Marie n'est inscrite à aucun cours de Jean ; message vide refusé.
    response = await client.post(
        f"/api/v1/instructor/students/{marie}/messages", json={"body": "Bonjour"}, headers=headers
    )
    assert response.status_code == 404
    response = await client.post(
        f"/api/v1/instructor/students/{demo}/messages", json={"body": " "}, headers=headers
    )
    assert response.status_code == 422

    client.cookies.clear()
    assert (await login(client, "apprenant.demo03@example.com", SEED_PASSWORD)).status_code == 200
    note = (await client.get("/api/v1/me/notifications")).json()["items"][0]
    assert note["title"] == "Message de Jean Martin"
    assert len(note["message"]) <= 300
