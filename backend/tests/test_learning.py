"""Jalon J2, lot 1 : inscriptions aux cours gratuits, accès aux leçons, lecture des vidéos."""

import asyncio
import secrets
import uuid
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import (
    Course,
    CourseStatus,
    Lesson,
    LessonAccess,
    Module,
    QuizQuestion,
    Video,
    VideoTier,
)
from app.modules.identity.models import User
from app.modules.learning.models import Enrollment
from app.scripts.seed import seed_database
from tests.helpers import csrf, login, register

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
LEARNER = "marie.dupont@example.com"
INSTRUCTOR = "jean.martin@example.com"
ADMIN = "camille.laurent@example.com"
FREE = "python-data-science"
PAID = "ml-fondamentaux"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _login(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _course(client: httpx.AsyncClient, slug: str) -> dict[str, Any]:
    response = await client.get(f"/api/v1/courses/{slug}")
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


async def _lessons(db: AsyncSession, slug: str) -> list[Lesson]:
    course_id = await db.scalar(select(Course.id).where(Course.slug == slug))
    return list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )


def _keys(value: Any) -> set[str]:
    """Toutes les clés d'un document JSON, à toutes les profondeurs."""
    if isinstance(value, dict):
        return set(value) | {k for v in value.values() for k in _keys(v)}
    if isinstance(value, list):
        return {k for v in value for k in _keys(v)}
    return set()


# ---------- Inscriptions ----------


@pytest.mark.usefixtures("seeded")
async def test_enroll_in_a_free_course_is_idempotent(client: httpx.AsyncClient) -> None:
    headers = await _login(client, LEARNER)
    course = await _course(client, FREE)
    assert course["enrollment"] is None
    seeded_learners = course["learnerCount"]  # apprenants de démonstration

    first = await client.post(f"/api/v1/courses/{course['course']['id']}/enrollments", headers=headers)
    assert first.status_code == 201, first.text
    assert first.json()["status"] == "active"
    again = await client.post(f"/api/v1/courses/{course['course']['id']}/enrollments", headers=headers)
    assert again.status_code == 200
    assert again.json()["id"] == first.json()["id"]

    detail = await _course(client, FREE)
    assert detail["enrollment"]["id"] == first.json()["id"]
    assert detail["learnerCount"] == seeded_learners + 1
    assert detail["progress"] == 0
    assert detail["nextLessonId"] == detail["lessonIds"][0]

    mine = (await client.get("/api/v1/me/courses")).json()
    assert [c["course"]["slug"] for c in mine] == [FREE]
    assert mine[0]["enrollment"]["status"] == "active"

    catalog = (await client.get("/api/v1/courses", params={"limit": 50})).json()["items"]
    card = next(c for c in catalog if c["course"]["slug"] == FREE)
    assert card["enrollment"]["id"] == first.json()["id"]
    assert card["learnerCount"] == seeded_learners + 1
    assert all(c["enrollment"] is None for c in catalog if c["course"]["slug"] != FREE)


@pytest.mark.usefixtures("seeded")
async def test_simultaneous_enrollments_create_a_single_row(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    headers = await _login(client, LEARNER)
    course_id = (await _course(client, FREE))["course"]["id"]
    responses = await asyncio.gather(
        *(client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers) for _ in range(4))
    )
    assert sorted(r.status_code for r in responses) == [200, 200, 200, 201]
    user_id = await db.scalar(select(User.id).where(User.email == LEARNER))
    assert (
        await db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.user_id == user_id))
        == 1
    )


@pytest.mark.usefixtures("seeded")
async def test_enrollment_refusals(client: httpx.AsyncClient, db: AsyncSession) -> None:
    paid = await db.scalar(select(Course.id).where(Course.slug == PAID))
    draft = await db.scalar(select(Course.id).where(Course.status == CourseStatus.DRAFT))
    free = await db.scalar(select(Course.id).where(Course.slug == FREE))

    # Compte non vérifié.
    me = await register(client, email="nouveau@example.com")
    response = await client.post(f"/api/v1/courses/{free}/enrollments", headers=csrf(me))
    assert response.status_code == 403
    assert response.json()["code"] == "email_not_verified"
    await client.post("/api/v1/auth/logout", headers=csrf(me))

    headers = await _login(client, LEARNER)
    response = await client.post(f"/api/v1/courses/{paid}/enrollments", headers=headers)
    assert response.status_code == 402
    assert response.json()["code"] == "payment_required"
    response = await client.post(f"/api/v1/courses/{draft}/enrollments", headers=headers)
    assert response.status_code == 404
    response = await client.post(f"/api/v1/courses/{uuid.uuid4()}/enrollments", headers=headers)
    assert response.status_code == 404
    # Sans jeton CSRF.
    response = await client.post(f"/api/v1/courses/{free}/enrollments")
    assert response.status_code == 403
    user_id = await db.scalar(select(User.id).where(User.email == LEARNER))
    assert (
        await db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.user_id == user_id))
        == 0
    )


@pytest.mark.usefixtures("seeded")
async def test_archived_course_stays_visible_to_its_learners(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    headers = await _login(client, LEARNER)
    course_id = (await _course(client, FREE))["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    course = await db.get(Course, uuid.UUID(course_id))
    assert course is not None
    course.status = CourseStatus.ARCHIVED
    await db.commit()

    assert (await client.get(f"/api/v1/courses/{FREE}")).status_code == 200
    lesson_id = (await _lessons(db, FREE))[1].id
    assert (await client.get(f"/api/v1/courses/{FREE}/lessons/{lesson_id}")).status_code == 200
    # Un cours archivé ne prend plus d'inscriptions ni de visiteurs.
    other = httpx.AsyncClient(transport=client._transport, base_url=str(client.base_url))
    async with other:
        assert (await other.get(f"/api/v1/courses/{FREE}")).status_code == 404


# ---------- Leçons ----------


@pytest.mark.usefixtures("seeded")
async def test_public_lesson_without_an_account(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db, FREE)
    assert lessons[0].access is LessonAccess.PUBLIC
    response = await client.get(f"/api/v1/courses/{FREE}/lessons/{lessons[0].id}")
    assert response.status_code == 200, response.text
    lesson = response.json()
    assert lesson["access"] == "public"
    assert lesson["prevLessonId"] is None
    assert lesson["nextLessonId"] == str(lessons[1].id)
    assert lesson["video"] == {"tier": "enrolled", "durationS": None}

    response = await client.get(f"/api/v1/courses/{FREE}/lessons/{lessons[1].id}")
    assert response.status_code == 401


@pytest.mark.usefixtures("seeded")
async def test_enrolled_lessons_require_an_active_enrollment(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db, FREE)
    url = f"/api/v1/courses/{FREE}/lessons/{lessons[1].id}"
    headers = await _login(client, LEARNER)
    response = await client.get(url)
    assert response.status_code == 403
    assert response.json()["code"] == "forbidden"

    course_id = (await _course(client, FREE))["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    response = await client.get(url)
    assert response.status_code == 200
    assert response.json()["prevLessonId"] == str(lessons[0].id)

    # La leçon ouverte devient la dernière leçon de l'inscription (bouton « Reprendre »).
    detail = await _course(client, FREE)
    assert detail["enrollment"]["lastLessonId"] == str(lessons[1].id)
    # Une leçon d'un autre cours n'est pas trouvée par ce chemin.
    foreign = (await _lessons(db, "react-typescript"))[0].id
    assert (await client.get(f"/api/v1/courses/{FREE}/lessons/{foreign}")).status_code == 404


@pytest.mark.usefixtures("seeded")
@pytest.mark.parametrize("email", [INSTRUCTOR, ADMIN])
async def test_course_owner_and_admin_read_every_lesson(
    client: httpx.AsyncClient, db: AsyncSession, email: str
) -> None:
    await _login(client, email)
    lessons = await _lessons(db, FREE)
    for lesson in lessons[:3]:
        response = await client.get(f"/api/v1/courses/{FREE}/lessons/{lesson.id}")
        assert response.status_code == 200, (email, response.text)


@pytest.mark.usefixtures("seeded")
async def test_quiz_never_reveals_the_answer(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _login(client, ADMIN)
    quizzes = [lesson for lesson in await _lessons(db, FREE) if lesson.type == "quiz"]
    assert quizzes
    lesson = (await client.get(f"/api/v1/courses/{FREE}/lessons/{quizzes[0].id}")).json()
    assert lesson["quiz"]
    assert {"id", "prompt", "options"} == set(lesson["quiz"][0])
    assert not {"answerIndex", "answer_index", "explanation"} & _keys(lesson)


@pytest.mark.usefixtures("seeded")
async def test_lesson_content_and_resources(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _login(client, ADMIN)
    payloads = [
        (await client.get(f"/api/v1/courses/{FREE}/lessons/{lesson.id}")).json()
        for lesson in await _lessons(db, FREE)
    ]
    resources = [r for p in payloads for r in p["resources"]]
    assert resources
    assert all(r["url"].startswith(("https://", "/")) for r in resources)
    readings = [p for p in payloads if p["type"] == "reading"]
    assert readings
    assert readings[0]["content"]


# ---------- Lecture des vidéos ----------


@pytest.mark.usefixtures("seeded")
async def test_playback_follows_the_video_tier(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db, FREE)
    public_lesson = lessons[0]
    # Leçon publique, vidéo réservée aux inscrits : la leçon se lit, pas la vidéo.
    response = await client.post(f"/api/v1/lessons/{public_lesson.id}/playback")
    assert response.status_code == 401

    headers = await _login(client, LEARNER)
    response = await client.post(f"/api/v1/lessons/{public_lesson.id}/playback", headers=headers)
    assert response.status_code == 403
    course_id = (await _course(client, FREE))["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    response = await client.post(f"/api/v1/lessons/{public_lesson.id}/playback", headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["tier"] == "enrolled"
    assert response.json()["url"] == "/videos/lecon-demo.mp4"
    assert "expiresAt" in response.json()


@pytest.mark.usefixtures("seeded")
async def test_public_video_plays_from_youtube_without_an_account(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lesson = (await _lessons(db, FREE))[0]
    video = await db.get(Video, lesson.video_id)
    assert video is not None
    video.tier = VideoTier.PUBLIC
    video.youtube_id = "dQw4w9WgXcQ"
    video.storage_key = None
    await db.commit()
    response = await client.post(f"/api/v1/lessons/{lesson.id}/playback")
    assert response.status_code == 200, response.text
    assert response.json() == {"tier": "public", "youtubeId": "dQw4w9WgXcQ"}


@pytest.mark.usefixtures("seeded")
async def test_playback_of_a_lesson_without_video(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _login(client, ADMIN)
    reading = next(lesson for lesson in await _lessons(db, FREE) if lesson.video_id is None)
    assert (await client.post(f"/api/v1/lessons/{reading.id}/playback")).status_code == 404


# ---------- Dernière leçon et export ----------


@pytest.mark.usefixtures("seeded")
async def test_last_lesson_and_account_export(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db, FREE)
    headers = await _login(client, LEARNER)
    url = f"/api/v1/me/courses/{FREE}/last-lesson"
    response = await client.put(url, json={"lessonId": str(lessons[2].id)}, headers=headers)
    assert response.status_code == 403

    course_id = (await _course(client, FREE))["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    response = await client.put(url, json={"lessonId": str(lessons[2].id)}, headers=headers)
    assert response.status_code == 204
    assert (await _course(client, FREE))["enrollment"]["lastLessonId"] == str(lessons[2].id)

    export = (await client.get("/api/v1/me/export")).json()
    assert [(e["courseTitle"], e["status"]) for e in export["enrollments"]] == [
        ("Python pour la data science", "active")
    ]


# ---------- Quiz corrigés côté serveur ----------


@pytest.mark.usefixtures("seeded")
async def test_quiz_is_graded_by_the_server(client: httpx.AsyncClient, db: AsyncSession) -> None:
    quiz = next(lesson for lesson in await _lessons(db, FREE) if lesson.type == "quiz")
    questions = list(
        await db.scalars(
            select(QuizQuestion).where(QuizQuestion.lesson_id == quiz.id).order_by(QuizQuestion.position)
        )
    )
    url = f"/api/v1/lessons/{quiz.id}/quiz-attempts"
    perfect = {"answers": [{"questionId": str(q.id), "optionIndex": q.answer_index} for q in questions]}

    assert (await client.post(url, json=perfect)).status_code == 401
    headers = await _login(client, LEARNER)
    assert (await client.post(url, json=perfect, headers=headers)).status_code == 403
    course_id = (await _course(client, FREE))["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)

    response = await client.post(url, json=perfect, headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["score"] == response.json()["total"] == len(questions)
    assert response.json()["results"][0]["explanation"] == questions[0].explanation

    # Première question fausse, deuxième sans réponse, les autres justes : deux erreurs.
    assert len(questions) >= 2
    wrong = (questions[0].answer_index + 1) % len(questions[0].options)
    partial = {
        "answers": [{"questionId": str(questions[0].id), "optionIndex": wrong}]
        + [{"questionId": str(q.id), "optionIndex": q.answer_index} for q in questions[2:]]
    }
    result = (await client.post(url, json=partial, headers=headers)).json()
    assert result["score"] == len(questions) - 2
    assert [r["correct"] for r in result["results"][:2]] == [False, False]
    assert result["results"][0]["answerIndex"] == questions[0].answer_index

    foreign = {"answers": [{"questionId": str(uuid.uuid4()), "optionIndex": 0}]}
    response = await client.post(url, json=foreign, headers=headers)
    assert response.status_code == 422
    response = await client.post(
        url, json={"answers": [{"questionId": str(questions[0].id), "optionIndex": -1}]}, headers=headers
    )
    assert response.status_code == 422
