"""Jalon J3, lot 2 : modération des cours par les admins (R9, R11), journal d'audit."""

import secrets
from typing import Any

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.mail import MemoryMailer
from app.modules.admin.models import AuditLog
from app.modules.catalog.models import Course, Lesson, Video, VideoStatus, VideoTier
from app.modules.identity.models import User
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
ADMIN = "camille.laurent@example.com"
LEARNER = "marie.dupont@example.com"
YOUTUBE_ID = "dQw4w9WgXcQ"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _course_id(db: AsyncSession, slug: str) -> str:
    course_id = await db.scalar(select(Course.id).where(Course.slug == slug))
    assert course_id is not None
    return str(course_id)


async def _moderate(
    client: httpx.AsyncClient, headers: dict[str, str], course_id: str, **body: Any
) -> httpx.Response:
    return await client.post(f"/api/v1/admin/courses/{course_id}/moderation", json=body, headers=headers)


async def _instructor_notifications(client: httpx.AsyncClient) -> list[dict[str, Any]]:
    await _as(client, INSTRUCTOR)
    items: list[dict[str, Any]] = (await client.get("/api/v1/me/notifications")).json()["items"]
    return items


@pytest.mark.usefixtures("seeded")
async def test_queue_order_and_access(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _as(client, LEARNER)
    assert (await client.get("/api/v1/admin/moderation/courses")).status_code == 403
    await _as(client, INSTRUCTOR)
    assert (await client.get("/api/v1/admin/moderation/courses")).status_code == 403

    # Revue demandée sur un cours publié : deuxième dans la file.
    headers = await _as(client, INSTRUCTOR)
    python_id = await _course_id(db, "python-data-science")
    await client.post(f"/api/v1/instructor/courses/{python_id}/request-review", headers=headers)

    await _as(client, ADMIN)
    items = (await client.get("/api/v1/admin/moderation/courses")).json()
    statuses = [i["course"]["status"] for i in items]
    assert statuses[0] == "review"  # nlp-avance
    assert items[0]["course"]["slug"] == "nlp-avance"
    assert items[1]["course"]["slug"] == "python-data-science"
    assert items[1]["revisionRequestedAt"] is not None
    assert "archived" not in statuses
    assert {"published", "draft"} <= set(statuses)
    assert all(i["pendingYoutube"] == [] for i in items)


@pytest.mark.usefixtures("seeded")
async def test_publish_and_reject(client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer) -> None:
    nlp = await _course_id(db, "nlp-avance")
    headers = await _as(client, ADMIN)
    # Motif obligatoire pour refuser.
    response = await _moderate(client, headers, nlp, decision="reject", note="court")
    assert response.status_code == 422
    response = await _moderate(client, headers, nlp, decision="reject", note="Ajoutez un quiz par module.")
    assert response.status_code == 200
    assert response.json()["course"]["status"] == "draft"
    assert response.json()["reviewNote"] == "Ajoutez un quiz par module."
    # Plus en modération : publier est refusé.
    assert (await _moderate(client, headers, nlp, decision="publish")).json()["code"] == "conflict"

    notes = await _instructor_notifications(client)
    assert notes[0]["title"] == "Cours refusé"
    assert "Ajoutez un quiz par module." in notes[0]["message"]
    assert notes[0]["link"] == f"/instructor/courses/{nlp}/edit"
    assert [m.subject for m in mailer.outbox] == ["Cours refusé"]

    # Le formateur corrige et soumet ; l'admin publie.
    instructor = await _as(client, INSTRUCTOR)
    draft = (await client.get(f"/api/v1/instructor/courses/{nlp}")).json()
    assert draft["reviewNote"] == "Ajoutez un quiz par module."
    assert (
        await client.post(f"/api/v1/instructor/courses/{nlp}/submit", headers=instructor)
    ).status_code == 200
    headers = await _as(client, ADMIN)
    published = await _moderate(client, headers, nlp, decision="publish")
    assert published.status_code == 200
    body = published.json()
    assert body["course"]["status"] == "published"
    assert body["course"]["publishedAt"] is not None
    assert body["reviewNote"] is None
    catalog = (await client.get("/api/v1/courses", params={"limit": 50})).json()
    assert any(c["course"]["slug"] == "nlp-avance" for c in catalog["items"])

    log = list(await db.scalars(select(AuditLog).order_by(AuditLog.created_at)))
    assert [entry.action for entry in log] == ["course.reject", "course.publish"]
    admin_id = await db.scalar(select(User.id).where(User.email == ADMIN))
    assert all(entry.actor_id == admin_id and entry.target_type == "course" for entry in log)
    assert log[0].details == {"before": "review", "after": "draft", "note": "Ajoutez un quiz par module."}


@pytest.mark.usefixtures("seeded")
async def test_unpublish_and_approve_revision(client: httpx.AsyncClient, db: AsyncSession) -> None:
    python_id = await _course_id(db, "python-data-science")
    ml_id = await _course_id(db, "ml-fondamentaux")
    headers = await _as(client, ADMIN)
    # Valider une revue suppose qu'elle ait été demandée.
    assert (await _moderate(client, headers, python_id, decision="approve_revision")).status_code == 409

    instructor = await _as(client, INSTRUCTOR)
    await client.post(f"/api/v1/instructor/courses/{python_id}/request-review", headers=instructor)
    headers = await _as(client, ADMIN)
    approved = (await _moderate(client, headers, python_id, decision="approve_revision")).json()
    assert approved["course"]["status"] == "published"
    assert approved["revisionRequestedAt"] is None

    assert (await _moderate(client, headers, ml_id, decision="unpublish")).status_code == 422
    response = await _moderate(client, headers, ml_id, decision="unpublish", note="Contenu à mettre à jour.")
    assert response.json()["course"]["status"] == "draft"
    # Hors catalogue, mais les inscrits gardent l'accès.
    assert (await client.get("/api/v1/courses", params={"q": "machine learning"})).json()["items"] == []
    await _as(client, "apprenant.demo01@example.com")
    assert (await client.get("/api/v1/courses/ml-fondamentaux")).status_code == 200

    titles = [n["title"] for n in await _instructor_notifications(client)]
    assert titles[:2] == ["Cours retiré du catalogue", "Revue validée"]


@pytest.mark.usefixtures("seeded")
async def test_public_video_needs_its_youtube_id(client: httpx.AsyncClient, db: AsyncSession) -> None:
    """Une vidéo « à publier sur YouTube » bloque la publication tant que l'admin n'a pas son identifiant."""
    nlp = await db.scalar(select(Course).where(Course.slug == "nlp-avance"))
    assert nlp is not None
    lesson = await db.scalar(
        select(Lesson).where(Lesson.course_id == nlp.id).order_by(Lesson.position).limit(1)
    )
    assert lesson is not None
    video = Video(
        owner_id=nlp.instructor_id,
        tier=VideoTier.PUBLIC,
        publish_to_youtube=True,
        storage_key="/videos/lecon-demo.mp4",
        status=VideoStatus.AWAITING_YOUTUBE,
    )
    db.add(video)
    await db.flush()
    lesson.video_id = video.id
    await db.commit()

    headers = await _as(client, ADMIN)
    items = (await client.get("/api/v1/admin/moderation/courses")).json()
    [pending] = items[0]["pendingYoutube"]
    assert pending == {
        "videoId": str(video.id),
        "lessonTitle": lesson.title,
        "downloadUrl": "/videos/lecon-demo.mp4",
    }
    response = await _moderate(client, headers, str(nlp.id), decision="publish")
    assert response.json()["code"] == "youtube_pending"
    bad = await _moderate(
        client,
        headers,
        str(nlp.id),
        decision="publish",
        youtubeIds=[{"videoId": str(video.id), "youtubeId": "x"}],
    )
    assert bad.status_code == 422
    response = await _moderate(
        client,
        headers,
        str(nlp.id),
        decision="publish",
        youtubeIds=[{"videoId": str(video.id), "youtubeId": YOUTUBE_ID}],
    )
    assert response.status_code == 200, response.text
    assert response.json()["pendingYoutube"] == []

    # La leçon publique se regarde désormais sans compte, sur YouTube.
    client.cookies.clear()
    playback = await client.post(f"/api/v1/lessons/{lesson.id}/playback")
    assert playback.status_code == 200, playback.text
    assert playback.json() == {"tier": "public", "youtubeId": YOUTUBE_ID}
