"""Lecture du catalogue : recherche, filtres, tri, pagination, fiche d'un cours, visibilité."""

import base64
import binascii
import hashlib
import hmac
import json
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from dataclasses import dataclass

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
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


# ---------- Curseur keyset signé et associé aux filtres ----------


def _fingerprint(filters: "CatalogFilters") -> str:
    fields = {
        "q": (filters.q or "").strip(),
        "category": filters.category,
        "level": filters.level,
        "free": filters.free,
        "min_rating": filters.min_rating,
        "sort": filters.sort,
    }
    canonical = json.dumps(fields, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()[:16]


def _cursor_signature(encoded: str) -> str:
    key = get_settings().secret_key.get_secret_value().encode()
    digest = hmac.new(key, encoded.encode(), hashlib.sha256).digest()[:16]
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def _sort_values(course: Course, sort: CourseSort) -> list[str]:
    rating = str(course.rating_avg) if course.rating_avg is not None else "-1"
    if sort == "popular":
        return [str(course.review_count), rating]
    if sort == "rating":
        return [rating, str(course.review_count)]
    if sort == "recent":
        return [course.published_at.isoformat() if course.published_at else "1970-01-01T00:00:00+00:00"]
    return [str(course.price_cents or 0)]


def encode_cursor(course: Course, filters: "CatalogFilters") -> str:
    payload = {
        "v": 1,
        "f": _fingerprint(filters),
        "k": _sort_values(course, filters.sort),
        "i": str(course.id),
    }
    raw = json.dumps(payload, separators=(",", ":")).encode()
    encoded = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    return f"{encoded}.{_cursor_signature(encoded)}"


def decode_cursor(cursor: str | None, filters: "CatalogFilters") -> tuple[list[str], uuid.UUID] | None:
    if cursor is None:
        return None
    try:
        encoded, signature = cursor.split(".", 1)
        if not hmac.compare_digest(signature, _cursor_signature(encoded)):
            raise ValueError("signature")
        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
        if (
            not isinstance(payload, dict)
            or payload.get("v") != 1
            or payload.get("f") != _fingerprint(filters)
        ):
            raise ValueError("filtres")
        values = payload["k"]
        if not isinstance(values, list) or not all(isinstance(v, str) for v in values):
            raise ValueError("cles")
        expected = 2 if filters.sort in ("popular", "rating") else 1
        if len(values) != expected:
            raise ValueError("taille")
        last_id = uuid.UUID(payload["i"])
        return values, last_id
    except (binascii.Error, ValueError, TypeError, KeyError, UnicodeDecodeError, IndexError) as exc:
        raise validation_error("Curseur invalide ou incompatible avec les filtres.", "cursor") from exc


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
    rating = func.coalesce(Course.rating_avg, Decimal("-1"))
    published = func.coalesce(Course.published_at, datetime(1970, 1, 1, tzinfo=UTC))
    order = {
        "popular": (Course.review_count.desc(), rating.desc()),
        "recent": (published.desc(),),
        "rating": (rating.desc(), Course.review_count.desc()),
        "price_asc": (price.asc(),),
        "price_desc": (price.desc(),),
    }[filters.sort]

    last = decode_cursor(filters.cursor, filters)
    if last is not None:
        keys, last_id = last
        if filters.sort == "popular":
            reviews, rate = int(keys[0]), Decimal(keys[1])
            stmt = stmt.where(
                or_(
                    Course.review_count < reviews,
                    and_(Course.review_count == reviews, rating < rate),
                    and_(Course.review_count == reviews, rating == rate, Course.id > last_id),
                )
            )
        elif filters.sort == "rating":
            rate, reviews = Decimal(keys[0]), int(keys[1])
            stmt = stmt.where(
                or_(
                    rating < rate,
                    and_(rating == rate, Course.review_count < reviews),
                    and_(rating == rate, Course.review_count == reviews, Course.id > last_id),
                )
            )
        elif filters.sort == "recent":
            timestamp = datetime.fromisoformat(keys[0])
            stmt = stmt.where(or_(published < timestamp, and_(published == timestamp, Course.id > last_id)))
        elif filters.sort == "price_asc":
            amount = int(keys[0])
            stmt = stmt.where(or_(price > amount, and_(price == amount, Course.id > last_id)))
        else:
            amount = int(keys[0])
            stmt = stmt.where(or_(price < amount, and_(price == amount, Course.id > last_id)))

    stmt = stmt.order_by(*order, Course.id.asc()).limit(filters.limit + 1)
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
    return CoursePage(
        items=items,
        next_cursor=encode_cursor(rows[filters.limit - 1][0], filters) if has_more else None,
    )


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
