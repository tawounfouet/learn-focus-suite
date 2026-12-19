"""Lecture du catalogue : recherche, filtres, tri, pagination, fiche d'un cours, visibilité."""

import base64
import binascii
import hashlib
import hmac
import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import ApiError, not_found, validation_error
from app.core.storage import media_url
from app.modules.catalog.models import Course, CourseLevel, CourseStatus, Lesson, Module
from app.modules.catalog.schemas import (
    CourseCardOut,
    CourseDetailOut,
    CourseOut,
    CoursePage,
    CourseSort,
    EnrollmentOut,
    LessonOutlineOut,
    ModuleOut,
    PublicUserOut,
)
from app.modules.identity.models import User, UserRole
from app.modules.learning.models import Enrollment, EnrollmentStatus, LessonProgress

DEFAULT_COVER = "/images/courses/default.svg"
MIN_REVIEWS_FOR_RATING = 3  # R12 : pas de note moyenne affichée en dessous


COVER_TTL = timedelta(hours=24)


def cover_url(cover_key: str | None) -> str:
    """Fichier statique du front (démonstration, clé « /… »), image déposée (URL pré-signée de
    24 h) ou couverture par défaut."""
    return media_url(cover_key, COVER_TTL) or DEFAULT_COVER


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
        scheduled_at=course.scheduled_at,
        trashed_at=course.trashed_at,
    )


def public_user_out(user: User) -> PublicUserOut:
    return PublicUserOut(
        id=user.id, first_name=user.first_name, last_name=user.last_name, role=user.role, bio=user.bio
    )


def can_view(course: Course, viewer: User | None, enrollment: Enrollment | None = None) -> bool:
    """R1 : un cours publié est public ; sinon, visible par son formateur, les admins et ses inscrits
    actifs (un cours archivé reste accessible à ceux qui l'ont suivi)."""
    if course.status is CourseStatus.PUBLISHED:
        return True
    if viewer is None:
        return False
    if enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE:
        return True
    return viewer.role is UserRole.ADMIN or viewer.id == course.instructor_id


def enrollment_out(enrollment: Enrollment) -> EnrollmentOut:
    return EnrollmentOut(
        id=enrollment.id,
        status=enrollment.status.value,
        enrolled_at=enrollment.enrolled_at,
        completed_at=enrollment.completed_at,
        last_lesson_id=enrollment.last_lesson_id,
    )


async def find_enrollment(db: AsyncSession, user: User | None, course_id: uuid.UUID) -> Enrollment | None:
    if user is None:
        return None
    return await db.scalar(
        select(Enrollment).where(Enrollment.user_id == user.id, Enrollment.course_id == course_id)
    )


def learner_count_subquery() -> Select[uuid.UUID, int]:
    return (
        select(Enrollment.course_id.label("course_id"), func.count().label("learner_count"))
        .where(Enrollment.status == EnrollmentStatus.ACTIVE)
        .group_by(Enrollment.course_id)
    )


def progress_fields(
    enrollment: Enrollment | None,
    lesson_ids: list[uuid.UUID],
    completed_ids: frozenset[uuid.UUID] | set[uuid.UUID] = frozenset(),
) -> dict[str, object]:
    """`LearnerProgress` : progression arrondie au pourcentage, leçons terminées, prochaine leçon
    (la première non terminée dans l'ordre de lecture ; la première du cours sinon)."""
    next_id = next((i for i in lesson_ids if i not in completed_ids), lesson_ids[0] if lesson_ids else None)
    if enrollment is None or enrollment.status is not EnrollmentStatus.ACTIVE:
        return {"enrollment": None, "progress": 0, "completed": 0, "next_lesson_id": next_id}
    done = sum(1 for i in lesson_ids if i in completed_ids)
    return {
        "enrollment": enrollment_out(enrollment),
        "progress": round(done * 100 / len(lesson_ids)) if lesson_ids else 0,
        "completed": done,
        "next_lesson_id": next_id,
    }


async def lesson_orders(db: AsyncSession, course_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[uuid.UUID]]:
    """Leçons de chaque cours, dans l'ordre de lecture."""
    rows = await db.execute(
        select(Lesson.course_id, Lesson.id)
        .join(Module, Module.id == Lesson.module_id)
        .where(Lesson.course_id.in_(course_ids))
        .order_by(Lesson.course_id, Module.position, Lesson.position)
    )
    orders: dict[uuid.UUID, list[uuid.UUID]] = {}
    for course_id, lesson_id in rows.all():
        orders.setdefault(course_id, []).append(lesson_id)
    return orders


async def completed_lessons(
    db: AsyncSession, enrollment_ids: list[uuid.UUID]
) -> dict[uuid.UUID, set[uuid.UUID]]:
    """Leçons terminées de chaque inscription."""
    rows = await db.execute(
        select(LessonProgress.enrollment_id, LessonProgress.lesson_id).where(
            LessonProgress.enrollment_id.in_(enrollment_ids)
        )
    )
    done: dict[uuid.UUID, set[uuid.UUID]] = {}
    for enrollment_id, lesson_id in rows.all():
        done.setdefault(enrollment_id, set()).add(lesson_id)
    return done


async def progress_by_course(
    db: AsyncSession, enrollments: list[Enrollment]
) -> dict[uuid.UUID, dict[str, object]]:
    """`LearnerProgress` de plusieurs inscriptions en deux requêtes (listes de cours)."""
    if not enrollments:
        return {}
    orders = await lesson_orders(db, [e.course_id for e in enrollments])
    done = await completed_lessons(db, [e.id for e in enrollments])
    return {
        e.course_id: progress_fields(e, orders.get(e.course_id, []), done.get(e.id, set()))
        for e in enrollments
    }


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


def lesson_stats() -> Select[uuid.UUID, int, int]:
    return select(
        Lesson.course_id.label("course_id"),
        func.count(Lesson.id).label("lesson_count"),
        func.coalesce(func.sum(Lesson.duration_min), 0).label("duration_min"),
    ).group_by(Lesson.course_id)


async def list_catalog(db: AsyncSession, filters: CatalogFilters, viewer: User | None = None) -> CoursePage:
    # Les tris ne dépendent pas des compteurs : on choisit d'abord la page, puis on compte leçons et
    # apprenants pour ses seuls cours (index lessons.course_id et enrollments(course_id, status)).
    # Agréger les tables entières à chaque page croissait avec le nombre d'inscriptions
    # (docs/operations/CATALOG_KEYSET_PAGINATION.md, CAT-05).
    stmt = (
        select(Course, User)
        .join(User, User.id == Course.instructor_id)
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
    page = rows[: filters.limit]
    page_ids = [row[0].id for row in page]
    lesson_totals: dict[uuid.UUID, tuple[int, int]] = {}
    learner_totals: dict[uuid.UUID, int] = {}
    if page_ids:
        lesson_totals = {
            course_id: (count, minutes)
            for course_id, count, minutes in (
                await db.execute(lesson_stats().where(Lesson.course_id.in_(page_ids)))
            ).all()
        }
        learner_totals = {
            course_id: count
            for course_id, count in (
                await db.execute(learner_count_subquery().where(Enrollment.course_id.in_(page_ids)))
            ).all()
        }
    enrollments: dict[uuid.UUID, Enrollment] = {}
    progress: dict[uuid.UUID, dict[str, object]] = {}
    if viewer is not None and page:
        course_ids = [row[0].id for row in page]
        enrollments = {
            e.course_id: e
            for e in await db.scalars(
                select(Enrollment).where(
                    Enrollment.user_id == viewer.id, Enrollment.course_id.in_(course_ids)
                )
            )
        }
        progress = await progress_by_course(db, list(enrollments.values()))
    items = [
        CourseCardOut(
            course=course_out(course),
            instructor=public_user_out(instructor),
            lesson_count=lesson_totals.get(course.id, (0, 0))[0],
            duration_min=lesson_totals.get(course.id, (0, 0))[1],
            learner_count=learner_totals.get(course.id, 0),
            **progress.get(course.id, progress_fields(None, [])),
        )
        for course, instructor in page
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


async def ordered_lessons(db: AsyncSession, course_id: uuid.UUID) -> list[Lesson]:
    """Leçons du cours dans l'ordre de lecture : modules dans l'ordre, puis leçons dans le module."""
    return list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )


async def learner_count(db: AsyncSession, course_id: uuid.UUID) -> int:
    count = await db.scalar(
        select(func.count())
        .select_from(Enrollment)
        .where(Enrollment.course_id == course_id, Enrollment.status == EnrollmentStatus.ACTIVE)
    )
    return int(count or 0)


async def get_course_detail(db: AsyncSession, id_or_slug: str, viewer: User | None) -> CourseDetailOut:
    course = await find_course(db, id_or_slug)
    enrollment = await find_enrollment(db, viewer, course.id) if course is not None else None
    if course is None or not can_view(course, viewer, enrollment):
        raise not_found("Cours")
    instructor = await db.get(User, course.instructor_id)
    if instructor is None:  # impossible : clé étrangère RESTRICT
        raise ApiError("internal_error", 500)

    modules = (
        await db.scalars(select(Module).where(Module.course_id == course.id).order_by(Module.position))
    ).all()
    lessons = await ordered_lessons(db, course.id)
    active = enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE
    done = (
        (await completed_lessons(db, [enrollment.id])).get(enrollment.id, set())
        if active and enrollment
        else set()
    )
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
                    completed=lesson.id in done,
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
        learner_count=await learner_count(db, course.id),
        **progress_fields(enrollment, lesson_ids, done),
        modules=module_views,
        lesson_ids=lesson_ids,
    )
