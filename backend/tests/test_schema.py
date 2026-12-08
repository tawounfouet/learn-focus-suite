"""Schéma : migrations sans dérive, contraintes et trigger de recherche."""

import uuid

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import new_id
from app.modules.catalog.models import (
    Course,
    CourseLevel,
    Lesson,
    LessonType,
    Module,
    Resource,
    ResourceKind,
    Video,
    VideoTier,
)
from app.modules.identity.models import User
from tests.conftest import alembic


def test_models_and_migrations_do_not_drift() -> None:
    result = alembic("check")
    assert result.returncode == 0, result.stdout + result.stderr


def test_new_ids_are_time_ordered_uuid7() -> None:
    ids = [new_id() for _ in range(50)]
    assert all(i.version == 7 for i in ids)
    assert ids == sorted(ids)


async def _add(db: AsyncSession, obj: object) -> None:
    """Insère dans un point de sauvegarde : un échec n'annule pas le reste du test."""
    async with db.begin_nested():
        db.add(obj)
        await db.flush()


async def _instructor(db: AsyncSession) -> User:
    user = User(email=f"{uuid.uuid4()}@example.com", first_name="Jean", last_name="Martin", password_hash="x")
    db.add(user)
    await db.flush()
    return user


async def _course(db: AsyncSession, title: str = "Développement web moderne", **kw: object) -> Course:
    owner = await _instructor(db)
    course = Course(
        slug=str(uuid.uuid4()),
        title=title,
        category="Développement web",
        level=CourseLevel.BEGINNER,
        instructor_id=owner.id,
        **kw,
    )
    db.add(course)
    await db.flush()
    return course


async def test_email_is_case_insensitive_and_unique(db: AsyncSession) -> None:
    db.add(User(email="Jean@Example.com", first_name="J", last_name="M"))
    await db.flush()
    db.add(User(email="jean@example.COM", first_name="J", last_name="M"))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_course_search_ignores_accents_and_weights_title(db: AsyncSession) -> None:
    await _course(db, "Développement web moderne", tags=["react", "typescript"])
    await _course(db, "Marketing digital", subtitle="Réseaux sociaux")

    async def search(q: str) -> list[str]:
        query = func.plainto_tsquery("french", func.unaccent(q))
        rows = await db.scalars(select(Course.title).where(Course.search.op("@@")(query)))
        return list(rows)

    assert await search("developpement") == ["Développement web moderne"]
    assert await search("TypeScript") == ["Développement web moderne"]
    assert await search("reseaux") == ["Marketing digital"]

    course = (await db.scalars(select(Course).where(Course.title == "Marketing digital"))).one()
    course.title = "Stratégie de contenu"
    await db.flush()
    assert await search("strategie") == ["Stratégie de contenu"]


async def test_course_category_and_price_are_checked(db: AsyncSession) -> None:
    for values in ({"category": "Cuisine"}, {"price_cents": -100}):
        with pytest.raises(IntegrityError):
            async with db.begin_nested():
                await _course_with(db, **values)


async def _course_with(db: AsyncSession, **values: object) -> Course:
    owner = await _instructor(db)
    fields: dict[str, object] = {
        "slug": str(uuid.uuid4()),
        "title": "Cours",
        "category": "Design",
        "level": CourseLevel.ADVANCED,
        "instructor_id": owner.id,
        **values,
    }
    course = Course(**fields)
    db.add(course)
    await db.flush()
    return course


async def test_lesson_cannot_point_to_a_module_of_another_course(db: AsyncSession) -> None:
    first = await _course(db)
    second = await _course(db, "Autre cours")
    module = Module(course_id=first.id, title="Module 1", position=0)
    db.add(module)
    await db.flush()

    db.add(
        Lesson(
            module_id=module.id,
            course_id=second.id,
            title="L",
            type=LessonType.READING,
            duration_min=5,
            position=0,
        )
    )
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_positions_can_be_swapped_within_a_transaction(db: AsyncSession) -> None:
    course = await _course(db)
    a = Module(course_id=course.id, title="A", position=0)
    b = Module(course_id=course.id, title="B", position=1)
    db.add_all([a, b])
    await db.flush()

    a.position, b.position = 1, 0  # contrainte unique différée : vérifiée au commit
    await db.flush()
    await db.commit()


async def test_video_source_must_match_its_tier(db: AsyncSession) -> None:
    owner = await _instructor(db)
    db.add_all(
        [
            Video(owner_id=owner.id, tier=VideoTier.PUBLIC, youtube_id="dQw4w9WgXcQ"),
            Video(
                owner_id=owner.id, tier=VideoTier.PUBLIC, publish_to_youtube=True, storage_key="videos/a.mp4"
            ),
            Video(owner_id=owner.id, tier=VideoTier.ENROLLED, storage_key="videos/b.mp4"),
        ]
    )
    await db.flush()

    db.add(Video(owner_id=owner.id, tier=VideoTier.ENROLLED, youtube_id="abc"))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_resource_has_exactly_one_https_source(db: AsyncSession) -> None:
    course = await _course(db)
    module = Module(course_id=course.id, title="M", position=0)
    db.add(module)
    await db.flush()
    lesson = Lesson(
        module_id=module.id,
        course_id=course.id,
        title="L",
        type=LessonType.READING,
        duration_min=5,
        position=0,
    )
    db.add(lesson)
    await db.flush()

    db.add(Resource(lesson_id=lesson.id, name="Slides", kind=ResourceKind.LINK, url="https://example.com/s"))
    await db.flush()
    for bad in (
        {"url": "http://example.com/s"},
        {"url": "https://example.com/s", "storage_key": "res/x.pdf"},
        {},
    ):
        with pytest.raises(IntegrityError):
            await _add(db, Resource(lesson_id=lesson.id, name="X", kind=ResourceKind.PDF, **bad))


async def test_extensions_are_installed(db: AsyncSession) -> None:
    rows = await db.scalars(text("SELECT extname FROM pg_extension WHERE extname IN ('citext', 'unaccent')"))
    assert sorted(rows) == ["citext", "unaccent"]
