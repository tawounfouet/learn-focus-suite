"""Studio, lot 1 : lecture et écriture d'une leçon seule, sans renvoyer tout le cours."""

import uuid
from typing import Literal
from urllib.parse import quote

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.modules.catalog.models import (
    CATEGORIES,
    Course,
    CourseStatus,
    Lesson,
    LessonAccess,
    LessonType,
    Module,
    QuizQuestion,
)
from app.modules.catalog.service import course_out, learner_count_subquery, lesson_stats, public_user_out
from app.modules.identity.models import User, UserRole
from app.modules.instructor.schemas import LessonIn
from app.modules.instructor.service import (
    apply_lesson,
    audit_admin_edit,
    draft_out,
    ensure_editor,
    ensure_not_trashed,
    set_archived,
    utcnow,
)
from app.modules.learning.models import Certificate, Enrollment
from app.modules.payments.models import Payment
from app.modules.payments.stats import revenue_by_course
from app.modules.studio import lifecycle
from app.modules.studio.schemas import (
    BulkOut,
    BulkResult,
    CourseBulkIn,
    CourseSort,
    CourseTab,
    LessonBulkIn,
    LessonTab,
    SearchHit,
    SearchOut,
    StudioCoursePage,
    StudioCourseRef,
    StudioCourseRow,
    StudioLessonOut,
    StudioLessonPage,
    StudioLessonRow,
    StudioModuleRef,
)

STATUS_LABELS = {
    CourseStatus.DRAFT: "brouillon",
    CourseStatus.REVIEW: "en révision",
    CourseStatus.SCHEDULED: "planifié",
    CourseStatus.PUBLISHED: "publié",
    CourseStatus.ARCHIVED: "archivé",
}


async def _lesson_and_course(
    db: AsyncSession, user: User, lesson_id: uuid.UUID, *, lock: bool = False
) -> tuple[Lesson, Course]:
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise not_found("Leçon")
    course = await db.get(Course, lesson.course_id, with_for_update=lock)
    if course is None:
        raise not_found("Leçon")
    ensure_editor(course, user)  # 404 : rien n'est révélé des cours des autres formateurs
    return lesson, course


async def _out(db: AsyncSession, course: Course, lesson_id: uuid.UUID) -> StudioLessonOut:
    draft = await draft_out(db, course)
    flat = [(m, mi, li, lesson) for mi, m in enumerate(draft.modules) for li, lesson in enumerate(m.lessons)]
    index = next(i for i, (_, _, _, lesson) in enumerate(flat) if lesson.id == lesson_id)
    module, module_index, lesson_index, lesson = flat[index]
    return StudioLessonOut(
        course=StudioCourseRef(
            id=course.id,
            slug=course.slug,
            title=course.title,
            status=course.status,
            updated_at=course.updated_at,
        ),
        module=StudioModuleRef(id=module.id, title=module.title, position=module_index + 1),
        lesson=lesson,
        position=lesson_index + 1,
        previous_lesson_id=flat[index - 1][3].id if index > 0 else None,
        next_lesson_id=flat[index + 1][3].id if index + 1 < len(flat) else None,
    )


async def get_lesson(db: AsyncSession, user: User, lesson_id: uuid.UUID) -> StudioLessonOut:
    lesson, course = await _lesson_and_course(db, user, lesson_id)
    return await _out(db, course, lesson.id)


async def update_lesson(
    db: AsyncSession, user: User, lesson_id: uuid.UUID, body: LessonIn
) -> StudioLessonOut:
    """Mêmes règles que l'enregistrement du cours : un cours en modération ne se modifie pas ; un
    cours publié reste publié (R10)."""
    lesson, course = await _lesson_and_course(db, user, lesson_id, lock=True)
    ensure_not_trashed(course)
    if course.status is CourseStatus.REVIEW:
        raise ApiError(
            "course_in_review",
            409,
            "Ce cours est en cours de modération : attendez la décision pour le modifier.",
        )
    await apply_lesson(db, user, lesson, body)
    course.updated_at = utcnow()
    audit_admin_edit(db, user, course, "course.edit", lesson_id=str(lesson.id))
    await db.flush()
    await db.refresh(course)
    return await _out(db, course, lesson.id)


# ---------- Listes (lot 2) ----------


def _course_scope(user: User) -> list[ColumnElement[bool]]:
    """Admin : tous les cours ; formateur : les siens."""
    return [] if user.role is UserRole.ADMIN else [Course.instructor_id == user.id]


def _like(q: str | None) -> str | None:
    q = (q or "").strip()
    return f"%{q.replace('%', '').replace('_', '')}%" if q else None


async def list_courses(
    db: AsyncSession,
    user: User,
    *,
    tab: CourseTab,
    q: str | None,
    category: str | None,
    instructor_id: uuid.UUID | None,
    sort: CourseSort,
    order: Literal["asc", "desc"],
    page: int,
    page_size: int,
) -> StudioCoursePage:
    base = _course_scope(user)
    if category:
        base.append(Course.category == category)
    if instructor_id and user.role is UserRole.ADMIN:
        base.append(Course.instructor_id == instructor_id)
    by_status = {
        str(status): int(n)
        for status, n in await db.execute(
            select(Course.status, func.count())
            .where(*base, Course.trashed_at.is_(None))
            .group_by(Course.status)
        )
    }
    trashed = int(
        await db.scalar(select(func.count()).select_from(Course).where(*base, Course.trashed_at.is_not(None)))
        or 0
    )
    counts = {
        "all": sum(by_status.values()),
        **{s.value: by_status.get(s.value, 0) for s in CourseStatus},
        "trash": trashed,
    }

    # La corbeille n'apparaît que dans son onglet.
    where = [*base, Course.trashed_at.is_not(None) if tab == "trash" else Course.trashed_at.is_(None)]
    if tab not in ("all", "trash"):
        where.append(Course.status == CourseStatus(tab))
    if pattern := _like(q):
        where.append(or_(Course.title.ilike(pattern), Course.slug.ilike(pattern)))
    total = int(await db.scalar(select(func.count()).select_from(Course).where(*where)) or 0)

    stats = lesson_stats().subquery()
    learners = learner_count_subquery().subquery()
    learner_count = func.coalesce(learners.c.learner_count, 0)
    column = {
        "updated": Course.updated_at,
        "created": Course.created_at,
        "title": func.lower(Course.title),
        "learners": learner_count,
    }[sort]
    rows = (
        await db.execute(
            select(Course, User, func.coalesce(stats.c.lesson_count, 0), learner_count)
            .join(User, User.id == Course.instructor_id)
            .outerjoin(stats, stats.c.course_id == Course.id)
            .outerjoin(learners, learners.c.course_id == Course.id)
            .where(*where)
            .order_by(column.asc() if order == "asc" else column.desc(), Course.id)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    revenue = await revenue_by_course(db, [row[0].id for row in rows])
    return StudioCoursePage(
        items=[
            StudioCourseRow(
                course=course_out(course),
                instructor=public_user_out(instructor),
                lesson_count=lessons,
                learner_count=count,
                revenue_cents=revenue.get(course.id, 0),
                review_note=course.review_note,
                revision_requested_at=course.revision_requested_at,
            )
            for course, instructor, lessons, count in rows
        ],
        total=total,
        counts=counts,
        page=page,
        page_size=page_size,
    )


async def list_lessons(
    db: AsyncSession,
    user: User,
    *,
    tab: LessonTab,
    q: str | None,
    course_id: uuid.UUID | None,
    access: LessonAccess | None,
    page: int,
    page_size: int,
) -> StudioLessonPage:
    base: list[ColumnElement[bool]] = [*_course_scope(user), Course.trashed_at.is_(None)]
    if course_id:
        base.append(Lesson.course_id == course_id)
    if access:
        base.append(Lesson.access == access)
    if pattern := _like(q):
        base.append(Lesson.title.ilike(pattern))
    joined = select(Lesson.type, func.count()).join(Course, Course.id == Lesson.course_id).where(*base)
    by_type = {str(t): int(n) for t, n in await db.execute(joined.group_by(Lesson.type))}
    counts = {"all": sum(by_type.values()), **{t.value: by_type.get(t.value, 0) for t in LessonType}}
    where = list(base)
    if tab != "all":
        where.append(Lesson.type == LessonType(tab))
    total = int(
        await db.scalar(
            select(func.count()).select_from(Lesson).join(Course, Course.id == Lesson.course_id).where(*where)
        )
        or 0
    )
    quiz = (
        select(QuizQuestion.lesson_id.label("lesson_id"), func.count().label("n"))
        .group_by(QuizQuestion.lesson_id)
        .subquery()
    )
    rows = (
        await db.execute(
            select(Lesson, Course, Module, func.coalesce(quiz.c.n, 0))
            .join(Course, Course.id == Lesson.course_id)
            .join(Module, Module.id == Lesson.module_id)
            .outerjoin(quiz, quiz.c.lesson_id == Lesson.id)
            .where(*where)
            .order_by(func.lower(Course.title), Course.id, Module.position, Lesson.position)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return StudioLessonPage(
        items=[
            StudioLessonRow(
                id=lesson.id,
                title=lesson.title,
                type=lesson.type,
                access=lesson.access,
                duration_min=lesson.duration_min,
                has_video=lesson.video_id is not None,
                quiz_count=questions,
                course=StudioCourseRef(
                    id=course.id,
                    slug=course.slug,
                    title=course.title,
                    status=course.status,
                    updated_at=course.updated_at,
                ),
                module=StudioModuleRef(id=module.id, title=module.title, position=module.position + 1),
                position=lesson.position + 1,
            )
            for lesson, course, module, questions in rows
        ],
        total=total,
        counts=counts,
        page=page,
        page_size=page_size,
    )


def _failure(item_id: uuid.UUID, error: ApiError) -> BulkResult:
    return BulkResult(id=item_id, ok=False, code=error.code, message=error.detail)


async def bulk_courses(db: AsyncSession, user: User, body: CourseBulkIn) -> BulkOut:
    """Chaque cours est traité seul (point de sauvegarde) : un refus n'annule pas les autres."""
    if body.action == "set_category" and body.category not in CATEGORIES:
        raise validation_error("Catégorie inconnue.", "category")
    results: list[BulkResult] = []
    for course_id in dict.fromkeys(body.ids):
        try:
            async with db.begin_nested():
                if body.action in ("archive", "unarchive"):
                    await set_archived(db, user, course_id, body.action == "archive")
                elif body.action == "trash":
                    await lifecycle.trash(db, user, course_id)
                elif body.action == "restore":
                    await lifecycle.restore(db, user, course_id)
                elif body.action == "delete":
                    await lifecycle.delete_course(db, user, course_id)
                else:
                    course = await db.get(Course, course_id, with_for_update=True)
                    if course is None:
                        raise not_found("Cours")
                    ensure_editor(course, user)
                    ensure_not_trashed(course)
                    if course.status is CourseStatus.REVIEW:
                        raise ApiError("course_in_review", 409, "Ce cours est en cours de modération.")
                    course.category = body.category or course.category
                    course.updated_at = utcnow()
                    audit_admin_edit(db, user, course, "course.edit", category=course.category)
            results.append(BulkResult(id=course_id, ok=True))
        except ApiError as error:
            results.append(_failure(course_id, error))
    done = sum(r.ok for r in results)
    return BulkOut(results=results, done=done, failed=len(results) - done)


async def bulk_lessons(db: AsyncSession, user: User, body: LessonBulkIn) -> BulkOut:
    results: list[BulkResult] = []
    for lesson_id in dict.fromkeys(body.ids):
        try:
            async with db.begin_nested():
                lesson, course = await _lesson_and_course(db, user, lesson_id, lock=True)
                ensure_not_trashed(course)
                if course.status is CourseStatus.REVIEW:
                    raise ApiError("course_in_review", 409, "Ce cours est en cours de modération.")
                lesson.access = body.access
                course.updated_at = utcnow()
                audit_admin_edit(db, user, course, "course.edit", lesson_id=str(lesson.id))
            results.append(BulkResult(id=lesson_id, ok=True))
        except ApiError as error:
            results.append(_failure(lesson_id, error))
    done = sum(r.ok for r in results)
    return BulkOut(results=results, done=done, failed=len(results) - done)


# ---------- Recherche globale ----------

LIMIT = 5


async def search(db: AsyncSession, user: User, q: str) -> SearchOut:
    """Cours et leçons du périmètre ; comptes (admin) ou apprenants (formateur) ; certificats et
    paiements (admin), par code ou identifiant Stripe."""
    term = q.strip()
    pattern = _like(term)
    hits: list[SearchHit] = []
    if not pattern or len(term) < 2:
        return SearchOut(hits=hits)
    scope = _course_scope(user)
    visible = [*scope, Course.trashed_at.is_(None)]
    for course in await db.scalars(
        select(Course)
        .where(*visible, or_(Course.title.ilike(pattern), Course.slug.ilike(pattern)))
        .order_by(Course.updated_at.desc())
        .limit(LIMIT)
    ):
        hits.append(
            SearchHit(
                kind="course",
                id=str(course.id),
                title=course.title,
                subtitle=f"Cours · {STATUS_LABELS[course.status]}",
                href=f"/studio/courses/{course.id}/edit",
            )
        )
    for lesson, course in await db.execute(
        select(Lesson, Course)
        .join(Course, Course.id == Lesson.course_id)
        .where(*visible, Lesson.title.ilike(pattern))
        .order_by(func.lower(Lesson.title))
        .limit(LIMIT)
    ):
        hits.append(
            SearchHit(
                kind="lesson",
                id=str(lesson.id),
                title=lesson.title,
                subtitle=f"Leçon · {course.title}",
                href=f"/studio/lessons/{lesson.id}",
            )
        )
    people = select(User).where(
        User.anonymized_at.is_(None),
        or_(User.email.ilike(pattern), (User.first_name + " " + User.last_name).ilike(pattern)),
    )
    if user.role is UserRole.ADMIN:
        href = "/studio/users?q="
        label = "Compte"
    else:
        mine = select(Enrollment.user_id).join(Course, Course.id == Enrollment.course_id).where(*scope)
        people = people.where(User.id.in_(mine))
        href = "/studio/students?q="
        label = "Apprenant"
    for person in await db.scalars(people.order_by(User.last_name, User.first_name).limit(LIMIT)):
        hits.append(
            SearchHit(
                kind="user",
                id=str(person.id),
                title=f"{person.first_name} {person.last_name}",
                subtitle=f"{label} · {person.email}",
                href=href + quote(person.email),
            )
        )
    if user.role is UserRole.ADMIN:
        for certificate in await db.scalars(
            select(Certificate).where(Certificate.code.ilike(f"{term}%")).limit(LIMIT)
        ):
            hits.append(
                SearchHit(
                    kind="certificate",
                    id=str(certificate.id),
                    title=certificate.code,
                    subtitle="Certificat" + (" · révoqué" if certificate.revoked_at else ""),
                    href=f"/verify/{quote(certificate.code)}",
                )
            )
        if term.startswith(("cs_", "pi_")):
            for payment, buyer in await db.execute(
                select(Payment, User)
                .join(User, User.id == Payment.user_id)
                .where(
                    or_(
                        Payment.stripe_session_id.startswith(term),
                        Payment.stripe_payment_intent_id.startswith(term),
                    )
                )
                .limit(LIMIT)
            ):
                hits.append(
                    SearchHit(
                        kind="payment",
                        id=str(payment.id),
                        title=f"Paiement de {buyer.first_name} {buyer.last_name}",
                        subtitle=f"Paiement · {payment.status.value} · {payment.amount_cents / 100:.2f} €",
                        href="/studio/payments?q=" + quote(buyer.email),
                    )
                )
    return SearchOut(hits=hits)
