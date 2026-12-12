"""Tableau de bord et statistiques du formateur. Revenus hors taxes des paiements payés."""

import uuid
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.months import local_midnight, month_keys, month_start, monthly_counts
from app.modules.catalog.models import Course, CourseStatus, Lesson
from app.modules.catalog.service import (
    completed_lessons,
    lesson_orders,
    progress_fields,
    public_user_out,
)
from app.modules.community.models import Comment
from app.modules.identity.models import User
from app.modules.instructor.schemas import (
    CommentLessonOut,
    CourseStatsOut,
    DistributionBucketOut,
    InstructorAnalyticsOut,
    InstructorDashboardOut,
    InstructorMonthOut,
    InstructorOverviewOut,
    InstructorTotalsOut,
    RecentCommentOut,
)
from app.modules.instructor.service import list_courses
from app.modules.learning.models import Enrollment, EnrollmentStatus
from app.modules.learning.service import user_zone
from app.modules.payments.models import Payment
from app.modules.payments.stats import monthly_revenue, revenue_by_course, revenue_total

ACTIVE_WINDOW = timedelta(days=30)
BUCKETS = (
    ("0–24 %", 0, 24),
    ("25–49 %", 25, 49),
    ("50–74 %", 50, 74),
    ("75–99 %", 75, 99),
    ("Terminé", 100, 100),
)


async def _courses(db: AsyncSession, instructor: User) -> list[Course]:
    """Cours du formateur hors archives, comme la maquette."""
    return list(
        await db.scalars(
            select(Course).where(
                Course.instructor_id == instructor.id, Course.status != CourseStatus.ARCHIVED
            )
        )
    )


async def _enrollments(db: AsyncSession, course_ids: list[uuid.UUID]) -> list[Enrollment]:
    if not course_ids:
        return []
    return list(
        await db.scalars(
            select(Enrollment).where(
                Enrollment.course_id.in_(course_ids), Enrollment.status == EnrollmentStatus.ACTIVE
            )
        )
    )


def _rate(done: int, total: int) -> int:
    return round(done * 100 / total) if total else 0


async def _monthly(
    db: AsyncSession, instructor: User, course_ids: list[uuid.UUID], months: int
) -> list[InstructorMonthOut]:
    zone = user_zone(instructor)
    today = datetime.now(UTC).astimezone(zone).date()
    since = local_midnight(month_start(today, months - 1), zone)
    keys = month_keys(today, months)
    enrolled: dict[str, int] = {}
    completed: dict[str, int] = {}
    revenue: dict[str, int] = {}
    if course_ids:
        scope = (Enrollment.course_id.in_(course_ids), Enrollment.status == EnrollmentStatus.ACTIVE)
        enrolled = await monthly_counts(db, Enrollment.enrolled_at, zone, since, *scope)
        completed = await monthly_counts(db, Enrollment.completed_at, zone, since, *scope)
        revenue = await monthly_revenue(db, zone, since, Payment.course_id.in_(course_ids))
    return [
        InstructorMonthOut(
            month=k,
            enrollments=enrolled.get(k, 0),
            completions=completed.get(k, 0),
            revenue_cents=revenue.get(k, 0),
        )
        for k in keys
    ]


async def _revenue_this_month(db: AsyncSession, instructor: User, course_ids: list[uuid.UUID]) -> int:
    if not course_ids:
        return 0
    zone = user_zone(instructor)
    today = datetime.now(UTC).astimezone(zone).date()
    return await revenue_total(
        db, Payment.course_id.in_(course_ids), Payment.paid_at >= local_midnight(month_start(today, 0), zone)
    )


async def dashboard(db: AsyncSession, instructor: User) -> InstructorDashboardOut:
    now = datetime.now(UTC)
    courses = await _courses(db, instructor)
    course_ids = [c.id for c in courses]
    enrollments = await _enrollments(db, course_ids)
    published = [c for c in courses if c.status is CourseStatus.PUBLISHED]
    rated = [c for c in published if c.rating_avg is not None and c.review_count]
    weight = sum(c.review_count for c in rated)
    average: float | None = None
    if weight:
        total = sum((Decimal(c.rating_avg or 0) * c.review_count for c in rated), Decimal(0))
        average = float((total / weight).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))
    overview = InstructorOverviewOut(
        total_courses=len(courses),
        published_courses=len(published),
        total_learners=len({e.user_id for e in enrollments}),
        active_learners=len({e.user_id for e in enrollments if e.last_activity_at >= now - ACTIVE_WINDOW}),
        average_rating=average,
        revenue_cents=sum((await revenue_by_course(db, course_ids)).values()),
        revenue_in_period_cents=await _revenue_this_month(db, instructor, course_ids),
        completion_rate=_rate(sum(1 for e in enrollments if e.completed_at), len(enrollments)),
    )
    rows = await list_courses(db, instructor)
    comments = []
    if course_ids:
        result = await db.execute(
            select(Comment, User, Lesson)
            .join(Lesson, Lesson.id == Comment.lesson_id)
            .join(User, User.id == Comment.author_id)
            .where(
                Lesson.course_id.in_(course_ids),
                Comment.author_id != instructor.id,
                Comment.deleted_at.is_(None),
            )
            .order_by(Comment.created_at.desc())
            .limit(5)
        )
        comments = [
            RecentCommentOut(
                id=comment.id,
                body=comment.body,
                created_at=comment.created_at,
                author=public_user_out(author),
                lesson=CommentLessonOut(id=lesson.id, title=lesson.title, course_id=lesson.course_id),
            )
            for comment, author, lesson in result.all()
        ]
    return InstructorDashboardOut(
        overview=overview,
        monthly=await _monthly(db, instructor, course_ids, 6),
        courses=[r for r in rows if r.course.status is CourseStatus.PUBLISHED],
        recent_comments=comments,
    )


async def analytics(db: AsyncSession, instructor: User, months: int) -> InstructorAnalyticsOut:
    courses = await _courses(db, instructor)
    course_ids = [c.id for c in courses]
    enrollments = await _enrollments(db, course_ids)
    monthly = await _monthly(db, instructor, course_ids, months)
    orders = await lesson_orders(db, course_ids) if course_ids else {}
    done = await completed_lessons(db, [e.id for e in enrollments]) if enrollments else {}
    counts = [0] * len(BUCKETS)
    for e in enrollments:
        pct = int(str(progress_fields(e, orders.get(e.course_id, []), done.get(e.id, set()))["progress"]))
        index = next(i for i, (_, low, high) in enumerate(BUCKETS) if low <= pct <= high)
        counts[index] += 1
    revenue = await revenue_by_course(db, course_ids)
    per_course = []
    for course in sorted(courses, key=lambda c: c.title):
        if course.status is not CourseStatus.PUBLISHED:
            continue
        mine = [e for e in enrollments if e.course_id == course.id]
        per_course.append(
            CourseStatsOut(
                id=course.id,
                title=course.title,
                learners=len(mine),
                completion_rate=_rate(sum(1 for e in mine if e.completed_at), len(mine)),
                rating=float(course.rating_avg)
                if course.rating_avg is not None and course.review_count >= 3
                else None,
                revenue_cents=revenue.get(course.id, 0),
            )
        )
    return InstructorAnalyticsOut(
        monthly=monthly,
        totals=InstructorTotalsOut(
            enrollments=sum(m.enrollments for m in monthly),
            completions=sum(m.completions for m in monthly),
            revenue_cents=sum(m.revenue_cents for m in monthly),
        ),
        distribution=[
            DistributionBucketOut(label=label, count=c)
            for (label, _, _), c in zip(BUCKETS, counts, strict=True)
        ],
        per_course=per_course,
    )
