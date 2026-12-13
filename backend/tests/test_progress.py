"""Jalon J2, lot 3 : leçons terminées, progression, minutes par jour local et séries (R4 à R7)."""

import asyncio
import secrets
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course, Lesson, Module
from app.modules.identity.models import User
from app.modules.learning.models import ActivityDaily, Enrollment, LessonProgress
from app.modules.learning.service import local_day, streak_days
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
LEARNER = "marie.dupont@example.com"
COURSE = "cybersecurite-intro"  # gratuit, 9 leçons


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _lessons(db: AsyncSession) -> list[Lesson]:
    course_id = await db.scalar(select(Course.id).where(Course.slug == COURSE))
    return list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )


async def _enrolled(client: httpx.AsyncClient) -> dict[str, str]:
    response = await login(client, LEARNER, SEED_PASSWORD)
    headers = csrf(response.json())
    course_id = (await client.get(f"/api/v1/courses/{COURSE}")).json()["course"]["id"]
    response = await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    assert response.status_code == 201, response.text
    return headers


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


async def _minutes(db: AsyncSession) -> int:
    return int(await db.scalar(select(func.coalesce(func.sum(ActivityDaily.minutes), 0))) or 0)


@pytest.mark.usefixtures("seeded")
async def test_progress_after_completing_lessons(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db)
    headers = await _enrolled(client)

    result = await _complete(client, headers, lessons[0])
    assert result == {
        "progress": round(100 / len(lessons)),
        "completed": 1,
        "nextLessonId": str(lessons[1].id),
        "courseCompleted": False,
        "certificateId": None,
    }
    # Une leçon terminée dans le désordre : la prochaine reste la première non terminée.
    await _complete(client, headers, lessons[2])
    detail = (await client.get(f"/api/v1/courses/{COURSE}")).json()
    assert detail["completed"] == 2
    assert detail["nextLessonId"] == str(lessons[1].id)
    outline = {lesson["id"]: lesson["completed"] for m in detail["modules"] for lesson in m["lessons"]}
    assert [outline[str(lesson.id)] for lesson in lessons[:3]] == [True, False, True]
    assert detail["enrollment"]["lastLessonId"] == str(lessons[2].id)

    mine = (await client.get("/api/v1/me/courses")).json()
    assert mine[0]["completed"] == 2
    assert mine[0]["progress"] == round(200 / len(lessons))
    card = next(
        c
        for c in (await client.get("/api/v1/courses", params={"limit": 50})).json()["items"]
        if c["course"]["slug"] == COURSE
    )
    assert card["completed"] == 2


@pytest.mark.usefixtures("seeded")
async def test_minutes_are_counted_on_the_first_validation_only(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db)
    headers = await _enrolled(client)
    await _complete(client, headers, lessons[0])
    await _complete(client, headers, lessons[0])  # déjà terminée : rien de plus
    assert await _minutes(db) == lessons[0].duration_min
    await _complete(client, headers, lessons[1])
    assert await _minutes(db) == lessons[0].duration_min + lessons[1].duration_min
    # Une seule ligne par jour local.
    assert await db.scalar(select(func.count()).select_from(ActivityDaily)) == 1
    # Décocher puis recocher une leçon ne compte pas ses minutes une seconde fois.
    await _complete(client, headers, lessons[0], completed=False)
    await _complete(client, headers, lessons[0])
    assert await _minutes(db) == lessons[0].duration_min + lessons[1].duration_min


@pytest.mark.usefixtures("seeded")
async def test_course_completion_happens_once_and_unchecking_reopens_it(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db)
    headers = await _enrolled(client)
    results = [await _complete(client, headers, lesson) for lesson in lessons]
    assert [r["courseCompleted"] for r in results] == [False] * (len(lessons) - 1) + [True]
    assert results[-1]["progress"] == 100
    assert results[-1]["nextLessonId"] is None
    # Valider à nouveau une leçon ne « termine » pas le cours une deuxième fois.
    assert (await _complete(client, headers, lessons[0]))["courseCompleted"] is False
    detail = (await client.get(f"/api/v1/courses/{COURSE}")).json()
    assert detail["enrollment"]["completedAt"] is not None

    # Décocher une leçon efface l'achèvement (R6) ; la recocher termine de nouveau le cours.
    reopened = await _complete(client, headers, lessons[3], completed=False)
    assert reopened["completed"] == len(lessons) - 1
    assert reopened["nextLessonId"] == str(lessons[3].id)
    assert (await client.get(f"/api/v1/courses/{COURSE}")).json()["enrollment"]["completedAt"] is None
    assert (await _complete(client, headers, lessons[3]))["courseCompleted"] is True


@pytest.mark.usefixtures("seeded")
async def test_simultaneous_validations_complete_the_course_once(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db)
    headers = await _enrolled(client)
    for lesson in lessons[:-2]:
        await _complete(client, headers, lesson)
    last_two = await asyncio.gather(*(_complete(client, headers, lesson) for lesson in lessons[-2:]))
    assert sorted(r["courseCompleted"] for r in last_two) == [False, True]


@pytest.mark.usefixtures("seeded")
async def test_completion_requires_an_active_enrollment(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db)
    response = await login(client, LEARNER, SEED_PASSWORD)
    headers = csrf(response.json())
    url = f"/api/v1/me/courses/{COURSE}/lessons/{lessons[0].id}/completion"
    response = await client.put(url, json={"completed": True}, headers=headers)
    assert response.status_code == 403
    # Leçon d'un autre cours.
    foreign = await db.scalar(select(Lesson.id).where(Lesson.course_id != lessons[0].course_id).limit(1))
    await _enrolled_again(client, headers)
    response = await client.put(
        f"/api/v1/me/courses/{COURSE}/lessons/{foreign}/completion", json={"completed": True}, headers=headers
    )
    assert response.status_code == 404
    response = await client.put(
        f"/api/v1/me/courses/{COURSE}/lessons/{uuid.uuid4()}/completion",
        json={"completed": True},
        headers=headers,
    )
    assert response.status_code == 404
    assert await db.scalar(select(func.count()).select_from(LessonProgress)) == 0


async def _enrolled_again(client: httpx.AsyncClient, headers: dict[str, str]) -> None:
    course_id = (await client.get(f"/api/v1/courses/{COURSE}")).json()["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)


@pytest.mark.usefixtures("seeded")
async def test_a_followed_lesson_cannot_be_deleted(client: httpx.AsyncClient, db: AsyncSession) -> None:
    """R10 : `RESTRICT` sur la leçon ; l'éditeur de cours (jalon J3) répondra 409 `lesson_in_use`."""
    lessons = await _lessons(db)
    headers = await _enrolled(client)
    await _complete(client, headers, lessons[0])
    await db.delete(await db.get(Lesson, lessons[0].id))
    with pytest.raises(IntegrityError):
        await db.flush()
    await db.rollback()


# ---------- Jour local et séries (R5, R7) ----------


def test_local_day_follows_the_user_time_zone() -> None:
    moment = datetime(2026, 12, 11, 23, 30, tzinfo=UTC)
    assert local_day(User(timezone="Europe/Paris"), moment) == date(2026, 12, 12)
    assert local_day(User(timezone="America/New_York"), moment) == date(2026, 12, 11)
    assert local_day(User(timezone="Pas/Un_Fuseau"), moment) == date(2026, 12, 12)  # repli sur Paris


@pytest.mark.usefixtures("seeded")
async def test_streak_counts_consecutive_local_days(db: AsyncSession) -> None:
    user = await db.scalar(select(User).where(User.email == LEARNER))
    assert user is not None
    now = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)
    today = date(2026, 12, 11)

    async def activity(*days_ago: int, minutes: int = 10) -> None:
        for n in days_ago:
            db.add(ActivityDaily(user_id=user.id, day=today - timedelta(days=n), minutes=minutes))
        await db.flush()

    assert await streak_days(db, user, now) == 0
    await activity(1, 2, 3)
    assert await streak_days(db, user, now) == 3  # rien aujourd'hui : la série court jusqu'à hier
    await activity(0)
    assert await streak_days(db, user, now) == 4
    await activity(5)  # trou le 4e jour : la série ne remonte pas jusque-là
    assert await streak_days(db, user, now) == 4
    await activity(4, minutes=0)  # un jour à 0 minute ne compte pas
    assert await streak_days(db, user, now) == 4
    # Le jour « d'aujourd'hui » dépend du fuseau actuel (R7) : à Auckland, on est déjà le 12.
    user.timezone = "Pacific/Auckland"
    assert await streak_days(db, user, now) == 4
    await db.rollback()


@pytest.mark.usefixtures("seeded")
async def test_export_and_deletion_of_progress_data(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lessons = await _lessons(db)
    headers = await _enrolled(client)
    await _complete(client, headers, lessons[0])
    export = (await client.get("/api/v1/me/export")).json()
    assert export["completedLessons"] == 1
    assert [a["minutes"] for a in export["activity"]] == [lessons[0].duration_min]

    response = await client.request("DELETE", "/api/v1/me", json={"password": SEED_PASSWORD}, headers=headers)
    assert response.status_code == 204, response.text
    assert await db.scalar(select(func.count()).select_from(ActivityDaily)) == 0
    # L'inscription reste (statistiques du cours), rattachée à un compte anonymisé.
    user = await db.scalar(select(User).where(User.email.like("supprime-%")))
    assert user is not None
    assert (
        await db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.user_id == user.id))
        == 1
    )
