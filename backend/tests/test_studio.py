"""Studio, lot 1 : leçon seule (lecture, écriture), blocs de contenu étendus, images du contenu."""

import secrets
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import boto3
import httpx
import pytest
from moto import mock_aws
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage as storage_module
from app.core.config import get_settings
from app.core.storage import get_storage
from app.modules.catalog.models import Course, CourseStatus, Lesson, MediaUpload
from app.modules.media.garbage import collect_garbage
from app.modules.media.models import StorageGarbage
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
OTHER_INSTRUCTOR = "anne.richard@example.com"
LEARNER = "marie.dupont@example.com"
BUCKET = "learnhub-media-test"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 56
COURSE = "python-data-science"

ALL_BLOCKS: list[dict[str, Any]] = [
    {"type": "heading", "text": "  Introduction  ", "level": 3},
    {
        "type": "paragraph",
        "text": "Du **gras**, de l'*italique*, du `code` et [un lien](https://docs.python.org).",
    },
    {"type": "list", "items": ["Premier", "Second"], "ordered": True},
    {"type": "code", "language": "python", "code": "print('ok')"},
    {"type": "callout", "text": "Attention aux espaces.", "variant": "warning"},
    {"type": "quote", "text": "Simple vaut mieux que complexe."},
    {"type": "divider"},
    {"type": "table", "header": True, "rows": [["Type", "Exemple"], ["int", "`42`"]]},
    {"type": "embed", "provider": "youtube", "videoId": "dQw4w9WgXcQ"},
]


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


@pytest.fixture
def s3(monkeypatch: pytest.MonkeyPatch) -> Iterator[Any]:
    monkeypatch.setenv("LH_S3_ENDPOINT", "https://s3.amazonaws.com")
    monkeypatch.setenv("LH_S3_ACCESS_KEY", "test")
    monkeypatch.setenv("LH_S3_SECRET_KEY", "test")
    monkeypatch.setenv("LH_S3_REGION", "us-east-1")
    monkeypatch.setenv("LH_S3_BUCKET", BUCKET)
    get_settings.cache_clear()
    storage_module._storage.cache_clear()
    with mock_aws():
        client = boto3.client("s3", region_name="us-east-1")
        client.create_bucket(Bucket=BUCKET)
        yield client
    get_settings.cache_clear()
    storage_module._storage.cache_clear()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _lessons(db: AsyncSession) -> list[Lesson]:
    course = await db.scalar(select(Course).where(Course.slug == COURSE))
    assert course is not None
    return list(
        await db.scalars(
            select(Lesson).where(Lesson.course_id == course.id).order_by(Lesson.module_id, Lesson.position)
        )
    )


def _edit(lesson: dict[str, Any], **changes: Any) -> dict[str, Any]:
    """Corps d'enregistrement d'une leçon à partir de sa lecture."""
    body = {k: lesson[k] for k in ("title", "type", "access", "durationMin", "summary")}
    return body | changes


@pytest.mark.usefixtures("seeded")
async def test_lesson_read_access_and_context(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db)
    first = lessons[0]
    await _as(client, INSTRUCTOR)
    response = await client.get(f"/api/v1/studio/lessons/{first.id}")
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["course"]["slug"] == COURSE
    assert data["module"]["position"] == 1
    assert data["position"] == 1
    assert data["previousLessonId"] is None
    assert data["nextLessonId"] is not None
    assert data["lesson"]["id"] == str(first.id)

    # Un quiz arrive avec ses bonnes réponses (éditeur seulement).
    quiz = next(lesson for lesson in lessons if lesson.type == "quiz")
    detail = (await client.get(f"/api/v1/studio/lessons/{quiz.id}")).json()
    assert all("answerIndex" in q for q in detail["lesson"]["quiz"])
    assert detail["previousLessonId"] is not None

    await _as(client, OTHER_INSTRUCTOR)
    assert (await client.get(f"/api/v1/studio/lessons/{first.id}")).status_code == 404
    await _as(client, LEARNER)
    assert (await client.get(f"/api/v1/studio/lessons/{first.id}")).status_code == 403


@pytest.mark.usefixtures("seeded")
async def test_lesson_content_blocks(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lesson = (await _lessons(db))[0]
    headers = await _as(client, INSTRUCTOR)
    url = f"/api/v1/studio/lessons/{lesson.id}"
    current = (await client.get(url)).json()["lesson"]
    saved = await client.put(url, json=_edit(current, content=ALL_BLOCKS, summary="Bases"), headers=headers)
    assert saved.status_code == 200, saved.text
    content = saved.json()["lesson"]["content"]
    assert [b["type"] for b in content] == [b["type"] for b in ALL_BLOCKS]
    assert content[0] == {"type": "heading", "text": "Introduction", "level": 3}
    assert content[8] == {"type": "embed", "provider": "youtube", "videoId": "dQw4w9WgXcQ"}
    assert saved.json()["lesson"]["summary"] == "Bases"

    # Les apprenants voient le même contenu.
    learner = await _as(client, LEARNER)
    await client.post(f"/api/v1/courses/{lesson.course_id}/enrollments", headers=learner)
    view = (await client.get(f"/api/v1/courses/{COURSE}/lessons/{lesson.id}")).json()
    assert view["content"] == content

    # Refus : lien non https, bloc inconnu, champ en trop, tableau irrégulier, vidéo invalide, niveau 4.
    headers = await _as(client, INSTRUCTOR)
    invalid: list[dict[str, Any]] = [
        {"type": "paragraph", "text": "[piège](javascript:alert(1))"},
        {"type": "html", "text": "<b>non</b>"},
        {"type": "paragraph", "text": "ok", "style": "color:red"},
        {"type": "table", "rows": [["a", "b"], ["c"]]},
        {"type": "embed", "videoId": "pas-une-id"},
        {"type": "heading", "text": "Titre", "level": 4},
        {"type": "image", "alt": "Sans fichier"},
        {"type": "image", "uploadId": "00000000-0000-0000-0000-000000000000", "alt": ""},
    ]
    for block in invalid:
        response = await client.put(url, json=_edit(current, content=[block]), headers=headers)
        assert response.status_code == 422, (block, response.text)

    # Quiz enregistré depuis le Studio ; cours en modération : plus de modification.
    quiz_body = _edit(
        current,
        type="quiz",
        quiz=[{"prompt": "2 + 2 ?", "options": ["3", "4"], "answerIndex": 1, "explanation": "Calcul."}],
    )
    quiz = (await client.put(url, json=quiz_body, headers=headers)).json()["lesson"]
    assert quiz["type"] == "quiz"
    assert quiz["quiz"][0]["answerIndex"] == 1
    await db.execute(update(Course).where(Course.id == lesson.course_id).values(status=CourseStatus.REVIEW))
    await db.commit()
    response = await client.put(url, json=quiz_body, headers=headers)
    assert response.status_code == 409
    assert response.json()["code"] == "course_in_review"


async def _upload_image(client: httpx.AsyncClient, headers: dict[str, str], s3: Any, db: AsyncSession) -> str:
    created = await client.post(
        "/api/v1/uploads",
        json={
            "purpose": "image",
            "contentType": "image/png",
            "sizeBytes": len(PNG),
            "fileName": "schéma.png",
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text
    upload_id: str = created.json()["uploadId"]
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == upload_id))
    s3.put_object(Bucket=BUCKET, Key=key, Body=PNG, ContentType="image/png")
    done = await client.post(f"/api/v1/uploads/{upload_id}/complete", json={}, headers=headers)
    assert done.status_code == 200, done.text
    return upload_id


@pytest.mark.usefixtures("seeded")
async def test_content_images(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    lesson = (await _lessons(db))[0]
    headers = await _as(client, INSTRUCTOR)
    url = f"/api/v1/studio/lessons/{lesson.id}"
    current = (await client.get(url)).json()["lesson"]
    upload_id = await _upload_image(client, headers, s3, db)
    image = {"type": "image", "uploadId": upload_id, "alt": "Schéma d'un DataFrame", "caption": "Figure 1"}
    saved = await client.put(url, json=_edit(current, content=[image]), headers=headers)
    assert saved.status_code == 200, saved.text
    [block] = saved.json()["lesson"]["content"]
    assert block["key"].startswith("uploads/image/")
    assert "X-Amz-Signature" in block["url"]
    assert "uploadId" not in block

    # L'apprenant reçoit l'URL signée, pas la clé.
    learner = await _as(client, LEARNER)
    await client.post(f"/api/v1/courses/{lesson.course_id}/enrollments", headers=learner)
    [seen] = (await client.get(f"/api/v1/courses/{COURSE}/lessons/{lesson.id}")).json()["content"]
    assert "key" not in seen
    assert "X-Amz-Signature" in seen["url"]

    # Réenregistrer avec la clé garde l'image ; une clé étrangère à la leçon est refusée.
    headers = await _as(client, INSTRUCTOR)
    keep = {"type": "image", "key": block["key"], "alt": "Schéma", "caption": ""}
    assert (await client.put(url, json=_edit(current, content=[keep]), headers=headers)).status_code == 200
    foreign = {**keep, "key": "uploads/avatar/someone/else.png"}
    assert (await client.put(url, json=_edit(current, content=[foreign]), headers=headers)).status_code == 422

    # Cours dupliqué, puis image retirée de l'original : notée, mais gardée car encore utilisée.
    copy = await client.post(f"/api/v1/instructor/courses/{lesson.course_id}/duplicate", headers=headers)
    assert copy.status_code == 201, copy.text
    assert (await client.put(url, json=_edit(current, content=[]), headers=headers)).status_code == 200
    assert block["key"] in set(await db.scalars(select(StorageGarbage.key)))
    later = datetime.now(UTC) + timedelta(hours=25)
    assert await collect_garbage(db, get_storage(), later) == 0
    assert s3.head_object(Bucket=BUCKET, Key=block["key"])["ContentLength"] == len(PNG)
