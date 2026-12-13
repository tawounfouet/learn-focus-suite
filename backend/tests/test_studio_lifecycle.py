"""Studio, lot 3 : planification de la publication, corbeille, suppression définitive, tâches de fond."""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.mail import MemoryMailer
from app.core.tasks import TaskQueue
from app.modules.admin.models import AuditLog
from app.modules.catalog.models import Course, CourseStatus, Lesson
from app.modules.media.models import StorageGarbage
from app.modules.notifications.service import Notifier
from app.modules.studio.lifecycle import publish_due, purge_trash
from app.scripts.seed import seed_database
from tests.helpers import csrf, login
from tests.test_instructor import _create, _to_body

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
OTHER_INSTRUCTOR = "anne.richard@example.com"
ADMIN = "camille.laurent@example.com"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


def _iso(moment: datetime) -> str:
    return moment.isoformat().replace("+00:00", "Z")


async def _save(
    client: httpx.AsyncClient, headers: dict[str, str], course_id: str, **extra: Any
) -> httpx.Response:
    draft = (await client.get(f"/api/v1/instructor/courses/{course_id}")).json()
    return await client.put(
        f"/api/v1/instructor/courses/{course_id}", json={**_to_body(draft), **extra}, headers=headers
    )


@pytest.mark.usefixtures("seeded")
async def test_schedule_moderation_and_publication(
    client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer
) -> None:
    headers = await _as(client, INSTRUCTOR)
    course_id = (await _create(client, headers))["course"]["id"]
    now = datetime.now(UTC)

    # Date souhaitée : future (5 minutes au moins), un an au plus ; avec fuseau.
    too_soon = await _save(client, headers, course_id, scheduledAt=_iso(now + timedelta(minutes=1)))
    assert too_soon.status_code == 422
    too_far = await _save(client, headers, course_id, scheduledAt=_iso(now + timedelta(days=400)))
    assert too_far.status_code == 422
    naive = await _save(client, headers, course_id, scheduledAt="2030-01-01T10:00:00")
    assert naive.status_code == 422
    when = (now + timedelta(days=3)).replace(microsecond=0)
    saved = await _save(client, headers, course_id, scheduledAt=_iso(when))
    assert saved.status_code == 200, saved.text
    assert datetime.fromisoformat(saved.json()["course"]["scheduledAt"]) == when
    # Champ absent : la date reste.
    assert (await _save(client, headers, course_id)).json()["course"]["scheduledAt"] is not None

    assert (
        await client.post(f"/api/v1/instructor/courses/{course_id}/submit", headers=headers)
    ).status_code == 200
    admin = await _as(client, ADMIN)
    queue = (await client.get("/api/v1/admin/moderation/courses")).json()
    assert next(i for i in queue if i["course"]["id"] == course_id)["course"]["scheduledAt"] is not None
    decided = await client.post(
        f"/api/v1/admin/courses/{course_id}/moderation", json={"decision": "publish"}, headers=admin
    )
    assert decided.status_code == 200, decided.text
    assert decided.json()["course"]["status"] == "scheduled"
    # Planifié : hors du catalogue.
    catalog = (await client.get("/api/v1/courses", params={"limit": 50})).json()
    assert all(c["course"]["id"] != course_id for c in catalog["items"])

    # Le formateur peut modifier un cours planifié et changer sa date, pas la retirer.
    headers = await _as(client, INSTRUCTOR)
    later = when + timedelta(days=1)
    assert (await _save(client, headers, course_id, scheduledAt=_iso(later))).status_code == 200
    assert (await _save(client, headers, course_id, scheduledAt=None)).status_code == 422

    # La tâche publie à l'heure et prévient le formateur.
    async with db.begin_nested():
        assert await publish_due(db, Notifier(db, TaskQueue(), mailer), later - timedelta(minutes=1)) == 0
        assert await publish_due(db, Notifier(db, TaskQueue(), mailer), later + timedelta(minutes=1)) == 1
    await db.commit()
    course = await db.get(Course, course_id)
    assert course is not None
    await db.refresh(course)
    assert course.status is CourseStatus.PUBLISHED
    assert course.scheduled_at is None
    actions = [e.action for e in await db.scalars(select(AuditLog).order_by(AuditLog.created_at))]
    assert actions[-3:] == ["course.publish", "course.schedule", "course.publish"]
    system = await db.scalar(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(1))
    assert system is not None
    assert system.actor_id is None


@pytest.mark.usefixtures("seeded")
async def test_publish_now_and_unschedule(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    first = (await _create(client, headers))["course"]["id"]
    second = (await _create(client, headers, title="Kubernetes pour débuter"))["course"]["id"]
    # Seul un cours planifié se publie tout de suite.
    early = await client.post(f"/api/v1/studio/courses/{first}/publish-now", headers=headers)
    assert early.json()["code"] == "conflict"
    future = datetime.now(UTC) + timedelta(days=2)
    await db.execute(
        update(Course)
        .where(Course.id.in_([first, second]))
        .values(status=CourseStatus.SCHEDULED, scheduled_at=future)
    )
    await db.commit()

    published = await client.post(f"/api/v1/studio/courses/{first}/publish-now", headers=headers)
    assert published.status_code == 200, published.text
    assert published.json()["course"]["status"] == "published"
    undone = await client.post(f"/api/v1/studio/courses/{second}/unschedule", headers=headers)
    assert undone.json()["course"]["status"] == "draft"
    assert undone.json()["course"]["scheduledAt"] is None
    # Un autre formateur : 404.
    other = await _as(client, OTHER_INSTRUCTOR)
    assert (await client.post(f"/api/v1/studio/courses/{second}/trash", headers=other)).status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_trash_restore_delete(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    course_id = (await _create(client, headers))["course"]["id"]
    published = await db.scalar(select(Course.id).where(Course.slug == "python-data-science"))

    # Un cours publié s'archive d'abord.
    refused = await client.post(f"/api/v1/studio/courses/{published}/trash", headers=headers)
    assert refused.json()["code"] == "course_not_trashable"

    trashed = await client.post(f"/api/v1/studio/courses/{course_id}/trash", headers=headers)
    assert trashed.status_code == 200
    assert trashed.json()["course"]["trashedAt"] is not None
    # Lecture possible, écriture refusée.
    assert (await client.get(f"/api/v1/instructor/courses/{course_id}")).status_code == 200
    assert (await _save(client, headers, course_id)).json()["code"] == "course_trashed"
    lesson_id = await db.scalar(select(Lesson.id).where(Lesson.course_id == course_id))
    edit = await client.put(
        f"/api/v1/studio/lessons/{lesson_id}",
        json={"title": "Bienvenue", "type": "video", "durationMin": 5},
        headers=headers,
    )
    assert edit.json()["code"] == "course_trashed"

    # Listes : seulement dans l'onglet Corbeille.
    page = (await client.get("/api/v1/studio/courses")).json()
    assert page["counts"]["trash"] == 1
    assert all(r["course"]["id"] != course_id for r in page["items"])
    in_trash = (await client.get("/api/v1/studio/courses", params={"tab": "trash"})).json()
    assert [r["course"]["id"] for r in in_trash["items"]] == [course_id]
    lessons = (await client.get("/api/v1/studio/lessons", params={"courseId": course_id})).json()
    assert lessons["total"] == 0

    restored = await client.post(f"/api/v1/studio/courses/{course_id}/restore", headers=headers)
    assert restored.json()["course"]["trashedAt"] is None
    assert (
        await client.post(f"/api/v1/studio/courses/{course_id}/restore", headers=headers)
    ).status_code == 409

    # Suppression : seulement depuis la corbeille, et sans historique.
    assert (await client.delete(f"/api/v1/studio/courses/{course_id}", headers=headers)).status_code == 409
    await client.post(f"/api/v1/studio/courses/{course_id}/trash", headers=headers)
    deleted = await client.delete(f"/api/v1/studio/courses/{course_id}", headers=headers)
    assert deleted.status_code == 204
    assert await db.get(Course, course_id) is None
    assert await db.scalar(select(Lesson.id).where(Lesson.course_id == course_id)) is None

    # Un cours avec des inscrits ne se supprime pas.
    archive = await client.post(f"/api/v1/instructor/courses/{published}/archive", headers=headers)
    assert archive.status_code == 200
    await client.post(f"/api/v1/studio/courses/{published}/trash", headers=headers)
    kept = await client.delete(f"/api/v1/studio/courses/{published}", headers=headers)
    assert kept.json()["code"] == "course_has_learners"

    actions = [e.action for e in await db.scalars(select(AuditLog).order_by(AuditLog.created_at))]
    assert actions == ["course.trash", "course.restore", "course.trash", "course.delete", "course.trash"]


@pytest.mark.usefixtures("seeded")
async def test_bulk_trash_and_purge(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    fresh = (await _create(client, headers))["course"]["id"]
    published = str(await db.scalar(select(Course.id).where(Course.slug == "python-data-science")))
    await db.execute(update(Course).where(Course.id == fresh).values(cover_key="covers/a.png"))
    await db.commit()
    out = await client.post(
        "/api/v1/studio/courses/bulk", json={"ids": [fresh, published], "action": "trash"}, headers=headers
    )
    assert out.json()["done"] == 1
    assert out.json()["results"][1]["code"] == "course_not_trashable"
    await client.post(f"/api/v1/instructor/courses/{published}/archive", headers=headers)
    assert (
        await client.post(
            "/api/v1/studio/courses/bulk", json={"ids": [published], "action": "trash"}, headers=headers
        )
    ).json()["done"] == 1

    # Après 30 jours : supprimé sans historique (fichiers à effacer), archivé sinon.
    now = datetime.now(UTC)
    assert await purge_trash(db, now) == (0, 0)
    deleted, archived = await purge_trash(db, now + timedelta(days=31))
    await db.commit()
    assert (deleted, archived) == (1, 1)
    assert await db.get(Course, fresh) is None
    kept = await db.scalar(select(Course).where(Course.id == published))
    assert kept is not None
    assert kept.status is CourseStatus.ARCHIVED
    assert kept.trashed_at is None
    assert await db.scalar(select(StorageGarbage.key).where(StorageGarbage.key == "covers/a.png"))


@pytest.mark.usefixtures("seeded")
async def test_unpublish_scheduled_course(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    course_id = (await _create(client, headers))["course"]["id"]
    await db.execute(
        update(Course)
        .where(Course.id == course_id)
        .values(status=CourseStatus.SCHEDULED, scheduled_at=datetime.now(UTC) + timedelta(days=1))
    )
    await db.commit()
    admin = await _as(client, ADMIN)
    out = await client.post(
        f"/api/v1/admin/courses/{course_id}/moderation",
        json={"decision": "unpublish", "note": "Le programme a changé, merci de revoir."},
        headers=admin,
    )
    assert out.status_code == 200, out.text
    assert out.json()["course"]["status"] == "draft"
    assert out.json()["course"]["scheduledAt"] is None
