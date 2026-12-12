"""Modération des avis : masquer avec un motif, réafficher ; la note du cours est recalculée (R12)."""

import uuid
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import not_found, validation_error
from app.modules.admin.models import audit
from app.modules.admin.pagination import decode_cursor, encode_cursor
from app.modules.admin.schemas import AdminReviewOut, AdminReviewPage, ReviewCourseOut, ReviewPatchIn
from app.modules.catalog.models import Course
from app.modules.catalog.service import public_user_out
from app.modules.community.models import CourseReview
from app.modules.community.service import refresh_course_rating
from app.modules.identity.models import User

PAGE_SIZE = 50
REASON_MIN = 5


def _out(review: CourseReview, course: Course, author: User) -> AdminReviewOut:
    return AdminReviewOut(
        id=review.id,
        course=ReviewCourseOut(id=course.id, slug=course.slug, title=course.title),
        author=public_user_out(author),
        rating=review.rating,
        body=review.body,
        created_at=review.created_at,
        updated_at=review.updated_at,
        hidden=review.hidden_at is not None,
        hidden_at=review.hidden_at,
        hidden_reason=review.hidden_reason,
    )


async def list_reviews(
    db: AsyncSession, *, state: Literal["visible", "hidden", "all"], q: str | None, cursor: str | None
) -> AdminReviewPage:
    """Les plus récemment modifiés d'abord ; `q` cherche dans le texte, le titre du cours ou l'auteur."""
    stmt = (
        select(CourseReview, Course, User)
        .join(Course, Course.id == CourseReview.course_id)
        .join(User, User.id == CourseReview.user_id)
    )
    if state == "visible":
        stmt = stmt.where(CourseReview.hidden_at.is_(None))
    elif state == "hidden":
        stmt = stmt.where(CourseReview.hidden_at.is_not(None))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                CourseReview.body.ilike(pattern),
                Course.title.ilike(pattern),
                User.first_name.ilike(pattern),
                User.last_name.ilike(pattern),
            )
        )
    if cursor:
        moment, review_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                CourseReview.updated_at < moment,
                (CourseReview.updated_at == moment) & (CourseReview.id < review_id),
            )
        )
    rows = (
        await db.execute(
            stmt.order_by(CourseReview.updated_at.desc(), CourseReview.id.desc()).limit(PAGE_SIZE + 1)
        )
    ).all()
    more = len(rows) > PAGE_SIZE
    rows = rows[:PAGE_SIZE]
    return AdminReviewPage(
        items=[_out(review, course, author) for review, course, author in rows],
        next_cursor=encode_cursor(rows[-1][0].updated_at, rows[-1][0].id) if more else None,
    )


async def set_hidden(
    db: AsyncSession, admin: User, review_id: uuid.UUID, body: ReviewPatchIn
) -> AdminReviewOut:
    review = await db.get(CourseReview, review_id, with_for_update=True)
    if review is None:
        raise not_found("Avis")
    course = await db.get(Course, review.course_id, with_for_update=True)
    author = await db.get(User, review.user_id)
    if course is None or author is None:  # impossible : clés étrangères
        raise not_found("Avis")
    if body.hidden:
        if body.reason is None or len(body.reason) < REASON_MIN:
            raise validation_error(f"Indiquez le motif ({REASON_MIN} caractères au moins).", "reason")
        if review.hidden_at is None:
            review.hidden_at = datetime.now(UTC)
            review.hidden_by = admin.id
            review.hidden_reason = body.reason
            audit(db, admin.id, "review.hide", "review", review.id, reason=body.reason, course=course.title)
    elif review.hidden_at is not None:
        review.hidden_at = None
        review.hidden_by = None
        review.hidden_reason = None
        audit(db, admin.id, "review.show", "review", review.id, course=course.title)
    await db.flush()
    await refresh_course_rating(db, course)
    return _out(review, course, author)
