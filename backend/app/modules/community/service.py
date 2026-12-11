"""Avis et notes (R12), commentaires des leçons (docs/API.md, section 2)."""

import base64
import binascii
import json
import uuid
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.core.ids import new_id
from app.modules.catalog.models import Course, Lesson
from app.modules.catalog.service import (
    MIN_REVIEWS_FOR_RATING,
    can_view,
    find_course,
    find_enrollment,
    public_user_out,
)
from app.modules.community.models import Comment, CourseReview
from app.modules.community.schemas import (
    CommentIn,
    CommentOut,
    CommentPage,
    ReviewDistribution,
    ReviewIn,
    ReviewOut,
    ReviewPage,
)
from app.modules.identity.models import User, UserRole
from app.modules.identity.service import utcnow
from app.modules.learning.models import EnrollmentStatus
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier

PAGE_SIZE = 50

# ---------- Curseur (date, identifiant) ----------


def _encode(created_at: datetime, item_id: uuid.UUID) -> str:
    raw = json.dumps([created_at.isoformat(), str(item_id)]).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _decode(cursor: str | None) -> tuple[datetime, uuid.UUID] | None:
    if not cursor:
        return None
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        moment, item_id = json.loads(base64.urlsafe_b64decode(padded))
        return datetime.fromisoformat(moment), uuid.UUID(item_id)
    except (ValueError, TypeError, binascii.Error, json.JSONDecodeError) as exc:
        raise validation_error("Curseur invalide.", "cursor") from exc


async def _active_learner(db: AsyncSession, user: User, course: Course) -> bool:
    enrollment = await find_enrollment(db, user, course.id)
    return enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE


# ---------- Commentaires ----------


async def _lesson_and_course(db: AsyncSession, lesson_id: uuid.UUID) -> tuple[Lesson, Course]:
    lesson = await db.get(Lesson, lesson_id)
    course = await db.get(Course, lesson.course_id) if lesson else None
    if lesson is None or course is None:
        raise not_found("Leçon")
    return lesson, course


async def _check_read(db: AsyncSession, course: Course, user: User) -> bool:
    """Lecture : inscrit actif, formateur du cours, admin. Renvoie « inscrit actif »."""
    learner = await _active_learner(db, user, course)
    if not can_view(course, user, None) and not learner:
        raise not_found("Leçon")
    if learner or user.role is UserRole.ADMIN or user.id == course.instructor_id:
        return learner
    raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour lire la discussion.")


def _comment_out(comment: Comment, author: User) -> CommentOut:
    deleted = comment.deleted_at is not None
    return CommentOut(
        id=comment.id,
        author=public_user_out(author),
        body="" if deleted else comment.body,
        created_at=comment.created_at,
        parent_id=comment.parent_id,
        deleted=deleted,
    )


async def list_comments(
    db: AsyncSession, lesson_id: uuid.UUID, user: User, cursor: str | None
) -> CommentPage:
    _, course = await _lesson_and_course(db, lesson_id)
    await _check_read(db, course, user)
    stmt = (
        select(Comment, User)
        .join(User, User.id == Comment.author_id)
        .where(Comment.lesson_id == lesson_id)
        .order_by(Comment.created_at, Comment.id)
        .limit(PAGE_SIZE + 1)
    )
    after = _decode(cursor)
    if after is not None:
        moment, last_id = after
        stmt = stmt.where(
            or_(Comment.created_at > moment, and_(Comment.created_at == moment, Comment.id > last_id))
        )
    rows = (await db.execute(stmt)).all()
    page = rows[:PAGE_SIZE]
    last = page[-1][0] if page else None
    return CommentPage(
        items=[_comment_out(comment, author) for comment, author in page],
        next_cursor=_encode(last.created_at, last.id) if last is not None and len(rows) > PAGE_SIZE else None,
    )


def _name(user: User) -> str:
    return f"{user.first_name} {user.last_name}".strip()


async def add_comment(
    db: AsyncSession, lesson_id: uuid.UUID, user: User, body: CommentIn, *, notifier: Notifier
) -> CommentOut:
    """Comptes vérifiés : inscrit actif ou formateur du cours.

    Notifie l'auteur du commentaire parent d'une réponse (in-app et e-mail selon ses préférences),
    et le formateur d'une nouvelle question (in-app).
    """
    lesson, course = await _lesson_and_course(db, lesson_id)
    learner = await _check_read(db, course, user)
    if not (learner or user.id == course.instructor_id):
        raise ApiError("forbidden", 403, "Seuls les inscrits et le formateur participent à la discussion.")
    parent: Comment | None = None
    if body.parent_id is not None:
        parent = await db.get(Comment, body.parent_id)
        if parent is None or parent.lesson_id != lesson.id:
            raise validation_error("Commentaire introuvable dans cette leçon.", "parentId")
        if parent.parent_id is not None:
            raise validation_error("On ne répond qu'à un commentaire, pas à une réponse.", "parentId")
    comment = Comment(
        id=new_id(), lesson_id=lesson.id, author_id=user.id, parent_id=body.parent_id, body=body.body
    )
    db.add(comment)
    await db.flush()
    await db.refresh(comment)

    link = f"/courses/{course.slug}/learn/{lesson.id}"
    if parent is not None:
        recipient = await db.get(User, parent.author_id)
        if recipient is not None and recipient.id != user.id and parent.deleted_at is None:
            await notifier.send(
                recipient,
                kind=NotificationKind.INFO,
                title="Nouvelle réponse à votre commentaire",
                message=f"{_name(user)} a répondu à votre commentaire sur la leçon « {lesson.title} ».",
                link=link,
                email="courseUpdates",
            )
    elif user.id != course.instructor_id:
        instructor = await db.get(User, course.instructor_id)
        if instructor is not None:
            await notifier.send(
                instructor,
                kind=NotificationKind.INFO,
                title="Nouveau commentaire sur votre cours",
                message=f"{_name(user)} a commenté la leçon « {lesson.title} » du cours « {course.title} ».",
                link=link,
            )
    return _comment_out(comment, user)


async def delete_comment(db: AsyncSession, comment_id: uuid.UUID, user: User) -> None:
    """Suppression logique par l'auteur, le formateur du cours ou un admin. Idempotente."""
    comment = await db.get(Comment, comment_id)
    if comment is None:
        raise not_found("Commentaire")
    _, course = await _lesson_and_course(db, comment.lesson_id)
    if not (user.id == comment.author_id or user.id == course.instructor_id or user.role is UserRole.ADMIN):
        raise not_found("Commentaire")
    if comment.deleted_at is None:
        comment.deleted_at = utcnow()


# ---------- Avis et notes (R12) ----------


def _review_out(review: CourseReview, author: User) -> ReviewOut:
    return ReviewOut(
        id=review.id,
        author=public_user_out(author),
        rating=review.rating,
        body=review.body,
        created_at=review.created_at,
        updated_at=review.updated_at,
    )


async def refresh_course_rating(db: AsyncSession, course: Course) -> None:
    """Note moyenne (une décimale) et nombre d'avis du cours, recalculés sur les avis visibles."""
    count, average = (
        await db.execute(
            select(func.count(), func.avg(CourseReview.rating)).where(
                CourseReview.course_id == course.id, CourseReview.hidden_at.is_(None)
            )
        )
    ).one()
    course.review_count = int(count)
    course.rating_avg = (
        Decimal(average).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP) if average is not None else None
    )


async def _visible_course(db: AsyncSession, course_ref: str, viewer: User | None) -> Course:
    course = await find_course(db, course_ref)
    enrollment = await find_enrollment(db, viewer, course.id) if course is not None else None
    if course is None or not can_view(course, viewer, enrollment):
        raise not_found("Cours")
    return course


async def list_reviews(
    db: AsyncSession, course_ref: str, viewer: User | None, cursor: str | None
) -> ReviewPage:
    course = await _visible_course(db, course_ref, viewer)
    counts = dict(
        (
            await db.execute(
                select(CourseReview.rating, func.count())
                .where(CourseReview.course_id == course.id, CourseReview.hidden_at.is_(None))
                .group_by(CourseReview.rating)
            )
        ).all()
    )
    stmt = (
        select(CourseReview, User)
        .join(User, User.id == CourseReview.user_id)
        .where(CourseReview.course_id == course.id, CourseReview.hidden_at.is_(None))
        .order_by(CourseReview.created_at.desc(), CourseReview.id.desc())
        .limit(PAGE_SIZE + 1)
    )
    after = _decode(cursor)
    if after is not None:
        moment, last_id = after
        stmt = stmt.where(
            or_(
                CourseReview.created_at < moment,
                and_(CourseReview.created_at == moment, CourseReview.id < last_id),
            )
        )
    rows = (await db.execute(stmt)).all()
    page = rows[:PAGE_SIZE]
    last = page[-1][0] if page else None
    mine = None
    if viewer is not None:
        own = await db.scalar(
            select(CourseReview).where(CourseReview.course_id == course.id, CourseReview.user_id == viewer.id)
        )
        mine = _review_out(own, viewer) if own else None
    total = sum(counts.values())
    return ReviewPage(
        rating=(
            float(course.rating_avg)
            if course.rating_avg is not None and total >= MIN_REVIEWS_FOR_RATING
            else None
        ),
        review_count=total,
        distribution=ReviewDistribution.model_validate({str(n): counts.get(n, 0) for n in range(1, 6)}),
        items=[_review_out(review, author) for review, author in page],
        next_cursor=_encode(last.created_at, last.id) if last is not None and len(rows) > PAGE_SIZE else None,
        mine=mine,
    )


async def save_review(
    db: AsyncSession, course_ref: str, user: User, body: ReviewIn, *, notifier: Notifier
) -> ReviewOut:
    """Un avis par apprenant et par cours, créé ou modifié (R12). Vérifié et inscrit actif ; pas le
    formateur de son propre cours."""
    course = await _visible_course(db, course_ref, user)
    if user.id == course.instructor_id:
        raise ApiError("forbidden", 403, "Vous ne pouvez pas noter votre propre cours.")
    if not await _active_learner(db, user, course):
        raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour le noter.")
    now = utcnow()
    existed = await db.scalar(
        select(CourseReview.id).where(CourseReview.course_id == course.id, CourseReview.user_id == user.id)
    )
    await db.execute(
        insert(CourseReview)
        .values(id=new_id(), course_id=course.id, user_id=user.id, rating=body.rating, body=body.body)
        .on_conflict_do_update(
            index_elements=[CourseReview.course_id, CourseReview.user_id],
            set_={"rating": body.rating, "body": body.body, "updated_at": now},
        )
    )
    review = await db.scalar(
        select(CourseReview)
        .where(CourseReview.course_id == course.id, CourseReview.user_id == user.id)
        .execution_options(populate_existing=True)
    )
    if review is None:  # impossible : la ligne vient d'être écrite
        raise ApiError("internal_error", 500)
    await refresh_course_rating(db, course)
    if existed is None:
        instructor = await db.get(User, course.instructor_id)
        if instructor is not None:
            await notifier.send(
                instructor,
                kind=NotificationKind.INFO,
                title="Nouvel avis sur votre cours",
                message=f"{_name(user)} a donné {body.rating}/5 au cours « {course.title} ».",
                link=f"/courses/{course.slug}",
            )
    return _review_out(review, user)


async def delete_review(db: AsyncSession, course_ref: str, user: User) -> None:
    course = await find_course(db, course_ref)
    if course is None:
        raise not_found("Cours")
    review = await db.scalar(
        select(CourseReview).where(CourseReview.course_id == course.id, CourseReview.user_id == user.id)
    )
    if review is None:
        raise not_found("Avis")
    await db.delete(review)
    await db.flush()
    await refresh_course_rating(db, course)
