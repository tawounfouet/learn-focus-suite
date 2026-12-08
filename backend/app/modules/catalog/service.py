"""Lecture du catalogue : recherche, filtres, tri, pagination, fiche d'un cours, visibilité."""

import base64
import binascii
import json
import uuid
from dataclasses import dataclass

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.modules.catalog.models import Course, CourseLevel, CourseStatus, Lesson, Module
from app.modules.catalog.schemas import (
    CourseCardOut,
    CourseDetailOut,
    CourseOut,
    CoursePage,
    CourseSort,
    LessonOutlineOut,
    ModuleOut,
    PublicUserOut,
)
from app.modules.identity.models import User, UserRole

DEFAULT_COVER = "/images/courses/default.svg"
MIN_REVIEWS_FOR_RATING = 3  # R12 : pas de note moyenne affichée en dessous


def cover_url(cover_key: str | None) -> str:
    # Une clé qui commence par « / » désigne un fichier statique servi par le front (démonstration).
    # Les couvertures déposées dans R2 arriveront au jalon J4.
    if cover_key and cover_key.startswith("/"):
        return cover_key
    return DEFAULT_COVER


def course_out(course: Course) -> CourseOut:
    rating = (
        float(course.rating_avg)
        if course.rating_avg is not None and course.review_count >= MIN_REVIEWS_FOR_RATING
        else None
    )
    return CourseOut(
        id=course.id,
        slug=course.slug,
        title=course.title,
        subtitle=course.subtitle,
        description=course.description,
        category=course.category,
        level=course.level,
        tags=list(course.tags),
        objectives=list(course.objectives),
        price_cents=course.price_cents,
        currency=course.currency,
        status=course.status,
        instructor_id=course.instructor_id,
        cover_url=cover_url(course.cover_key),
        rating=rating,
        review_count=course.review_count,
        created_at=course.created_at,
        updated_at=course.updated_at,
        published_at=course.published_at,
    )


def public_user_out(user: User) -> PublicUserOut:
    return PublicUserOut(
        id=user.id, first_name=user.first_name, last_name=user.last_name, role=user.role, bio=user.bio
    )


def can_view(course: Course, viewer: User | None) -> bool:
    """R1 : un cours publié est public ; sinon, visible par son formateur et les admins.
    Les apprenants inscrits s'ajouteront au jalon J2."""
    if course.status is CourseStatus.PUBLISHED:
        return True
    if viewer is None:
        return False
    return viewer.role is UserRole.ADMIN or viewer.id == course.instructor_id


def ensure_owner(course: Course, user: User) -> None:
    """Contrôle « formateur du cours » des routes d'édition. Répond 404 pour ne rien révéler."""
    if course.instructor_id != user.id:
        raise not_found("Cours")


# ---------- Pagination par curseur opaque ----------


def encode_cursor(offset: int) -> str:
    return base64.urlsafe_b64encode(json.dumps({"o": offset}).encode()).decode().rstrip("=")


def decode_cursor(cursor: str | None) -> int:
    if not cursor:
        return 0
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        offset = json.loads(base64.urlsafe_b64decode(padded))["o"]
    except (binascii.Error, ValueError, KeyError, TypeError) as exc:
        raise validation_error("Curseur de pagination invalide.", "cursor") from exc
    if not isinstance(offset, int) or offset < 0:
        raise validation_error("Curseur de pagination invalide.", "cursor")
    return offset


# ---------- Requêtes ----------


@dataclass
class CatalogFilters:
    q: str | None = None
    category: str | None = None
    level: CourseLevel | None = None
    free: bool | None = None
    min_rating: float | None = None
    sort: CourseSort = "popular"
    limit: int = 20
    cursor: str | None = None


def _lesson_stats() -> Select[uuid.UUID, int, int]:
    return select(
        Lesson.course_id.label("course_id"),
        func.count(Lesson.id).label("lesson_count"),
        func.coalesce(func.sum(Lesson.duration_min), 0).label("duration_min"),
    ).group_by(Lesson.course_id)


async def list_catalog(db: AsyncSession, filters: CatalogFilters) -> CoursePage:
    stats = _lesson_stats().subquery()
    lesson_count = func.coalesce(stats.c.lesson_count, 0)
    duration = func.coalesce(stats.c.duration_min, 0)

    stmt = (
        select(Course, User, lesson_count, duration)
        .join(User, User.id == Course.instructor_id)
        .outerjoin(stats, stats.c.course_id == Course.id)
        .where(Course.status == CourseStatus.PUBLISHED)
    )
    if filters.q and filters.q.strip():
        query = func.plainto_tsquery("french", func.unaccent(filters.q.strip()))
        stmt = stmt.where(Course.search.op("@@")(query))
    if filters.category:
        stmt = stmt.where(Course.category == filters.category)
    if filters.level:
        stmt = stmt.where(Course.level == filters.level)
    if filters.free is True:
        stmt = stmt.where(or_(Course.price_cents.is_(None), Course.price_cents == 0))
    elif filters.free is False:
        stmt = stmt.where(Course.price_cents > 0)
    if filters.min_rating is not None:
        stmt = stmt.where(
            and_(Course.review_count >= MIN_REVIEWS_FOR_RATING, Course.rating_avg >= filters.min_rating)
        )

    price = func.coalesce(Course.price_cents, 0)
    order = {
        # Popularité : nombre d'avis tant que les inscriptions n'existent pas (jalon J2).
        "popular": (Course.review_count.desc(), Course.rating_avg.desc().nulls_last()),
        "recent": (Course.published_at.desc().nulls_last(),),
        "rating": (Course.rating_avg.desc().nulls_last(), Course.review_count.desc()),
        "price_asc": (price.asc(),),
        "price_desc": (price.desc(),),
    }[filters.sort]
    offset = decode_cursor(filters.cursor)
    stmt = stmt.order_by(*order, Course.id).offset(offset).limit(filters.limit + 1)

    rows = (await db.execute(stmt)).all()
    has_more = len(rows) > filters.limit
    items = [
        CourseCardOut(
            course=course_out(course),
            instructor=public_user_out(instructor),
            lesson_count=count,
            duration_min=minutes,
            learner_count=0,
        )
        for course, instructor, count, minutes in rows[: filters.limit]
    ]
    return CoursePage(items=items, next_cursor=encode_cursor(offset + filters.limit) if has_more else None)


async def find_course(db: AsyncSession, id_or_slug: str) -> Course | None:
    try:
        course_id = uuid.UUID(id_or_slug)
    except ValueError:
        return await db.scalar(select(Course).where(Course.slug == id_or_slug))
    return await db.get(Course, course_id)


async def get_course_detail(db: AsyncSession, id_or_slug: str, viewer: User | None) -> CourseDetailOut:
    course = await find_course(db, id_or_slug)
    if course is None or not can_view(course, viewer):
        raise not_found("Cours")
    instructor = await db.get(User, course.instructor_id)
    if instructor is None:  # impossible : clé étrangère RESTRICT
        raise ApiError("internal_error", 500)

    modules = (
        await db.scalars(select(Module).where(Module.course_id == course.id).order_by(Module.position))
    ).all()
    lessons = (
        await db.scalars(select(Lesson).where(Lesson.course_id == course.id).order_by(Lesson.position))
    ).all()
    by_module: dict[uuid.UUID, list[Lesson]] = {}
    for lesson in lessons:
        by_module.setdefault(lesson.module_id, []).append(lesson)

    module_views = [
        ModuleOut(
            id=m.id,
            title=m.title,
            duration_min=sum(lesson.duration_min for lesson in by_module.get(m.id, [])),
            lessons=[
                LessonOutlineOut(
                    id=lesson.id,
                    title=lesson.title,
                    type=lesson.type,
                    access=lesson.access,
                    duration_min=lesson.duration_min,
                )
                for lesson in by_module.get(m.id, [])
            ],
        )
        for m in modules
    ]
    lesson_ids = [lesson.id for m in module_views for lesson in m.lessons]
    return CourseDetailOut(
        course=course_out(course),
        instructor=public_user_out(instructor),
        lesson_count=len(lesson_ids),
        duration_min=sum(m.duration_min for m in module_views),
        learner_count=0,
        next_lesson_id=lesson_ids[0] if lesson_ids else None,
        modules=module_views,
        lesson_ids=lesson_ids,
    )
