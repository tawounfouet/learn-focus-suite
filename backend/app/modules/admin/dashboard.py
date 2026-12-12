"""Tableau de bord et rapports de l'admin. Revenus hors taxes des paiements payés."""

import uuid
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.months import (
    local_midnight,
    month_keys,
    month_start,
    monthly_counts,
    previous_period,
    trend_pct,
)
from app.modules.admin.moderation import list_courses
from app.modules.admin.schemas import (
    AdminDashboardOut,
    AdminMonthOut,
    AdminOverviewOut,
    AdminReportsOut,
    RecentUserOut,
    ReportCourseOut,
    ReportInstructorOut,
    ReportMoneyOut,
    ReportMonthOut,
    ReportTotalOut,
)
from app.modules.catalog.models import Course, CourseStatus
from app.modules.identity.models import User
from app.modules.learning.models import Enrollment, EnrollmentStatus
from app.modules.learning.service import user_zone
from app.modules.payments.stats import (
    Breakdown,
    breakdown_by,
    monthly_revenue,
    net_between,
    revenue_by_course,
    revenue_total,
)


async def _count(db: AsyncSession, *where: ColumnElement[bool]) -> int:
    return int(await db.scalar(select(func.count()).select_from(User).where(*where)) or 0)


async def dashboard(db: AsyncSession, admin: User) -> AdminDashboardOut:
    zone = user_zone(admin)
    now = datetime.now(UTC)
    month_begin, prev_begin, prev_end = previous_period(now, zone)
    live = User.anonymized_at.is_(None)
    overview = AdminOverviewOut(
        total_users=await _count(db, live),
        new_users_this_month=(this := await _count(db, live, User.joined_at >= month_begin)),
        new_users_trend=trend_pct(
            this, await _count(db, live, User.joined_at >= prev_begin, User.joined_at <= prev_end)
        ),
        published_courses=int(
            await db.scalar(select(func.count()).where(Course.status == CourseStatus.PUBLISHED)) or 0
        ),
        published_this_month=int(
            await db.scalar(
                select(func.count()).where(
                    Course.status == CourseStatus.PUBLISHED, Course.published_at >= month_begin
                )
            )
            or 0
        ),
        active_users_30d=await _count(db, live, User.last_active_at >= now - timedelta(days=30)),
        revenue_total_cents=await revenue_total(db),
        revenue_this_month_cents=(revenue_month := await net_between(db, zone, month_begin)),
        revenue_trend=trend_pct(revenue_month, await net_between(db, zone, prev_begin, prev_end)),
        pending_reviews=int(
            await db.scalar(select(func.count()).where(Course.status == CourseStatus.REVIEW)) or 0
        ),
    )
    today = now.astimezone(zone).date()
    since = local_midnight(month_start(today, 5), zone)
    new_users = await monthly_counts(db, User.joined_at, zone, since, live)
    revenue = await monthly_revenue(db, zone, since)
    recent = await db.scalars(
        select(User).where(live).order_by(User.joined_at.desc(), User.id.desc()).limit(5)
    )
    courses = sorted(await list_courses(db), key=lambda c: c.course.updated_at, reverse=True)[:5]
    return AdminDashboardOut(
        overview=overview,
        monthly=[
            AdminMonthOut(month=k, revenue_cents=revenue.get(k, 0), new_users=new_users.get(k, 0))
            for k in month_keys(today, 6)
        ],
        recent_users=[
            RecentUserOut(
                id=u.id,
                first_name=u.first_name,
                last_name=u.last_name,
                role=u.role,
                bio=u.bio,
                email=u.email,
                joined_at=u.joined_at,
            )
            for u in recent
        ],
        latest_courses=list(courses),
    )


async def reports(db: AsyncSession, admin: User, months: int) -> AdminReportsOut:
    zone = user_zone(admin)
    today = datetime.now(UTC).astimezone(zone).date()
    since = local_midnight(month_start(today, months - 1), zone)
    active = Enrollment.status == EnrollmentStatus.ACTIVE
    enrolled = await monthly_counts(db, Enrollment.enrolled_at, zone, since, active)
    completed = await monthly_counts(db, Enrollment.completed_at, zone, since, active)
    new_users = await monthly_counts(db, User.joined_at, zone, since, User.anonymized_at.is_(None))
    cells = await breakdown_by(db, zone, since, by_instructor=True)
    revenue_per_course = await revenue_by_course(db)
    keys = month_keys(today, months)
    by_month: dict[str, Breakdown] = {k: Breakdown() for k in keys}
    by_instructor: dict[uuid.UUID, dict[str, Breakdown]] = {}
    for (instructor_id, month), cell in cells.items():
        if month in by_month and instructor_id is not None:
            by_month[month].add(cell)
            by_instructor.setdefault(instructor_id, {k: Breakdown() for k in keys})[month].add(cell)
    instructors = (
        {u.id: u for u in await db.scalars(select(User).where(User.id.in_(list(by_instructor))))}
        if by_instructor
        else {}
    )
    per_instructor = sorted(
        (
            ReportInstructorOut(
                id=instructor_id,
                name=f"{instructors[instructor_id].first_name} {instructors[instructor_id].last_name}",
                email=instructors[instructor_id].email,
                monthly=[_money(k, cell) for k, cell in months_.items()],
                total=_total(months_.values()),
            )
            for instructor_id, months_ in by_instructor.items()
            if instructor_id in instructors
        ),
        key=lambda r: (-r.total.net_cents, r.name),
    )

    stats = (
        select(
            Enrollment.course_id.label("course_id"),
            func.count().label("learners"),
            func.count(Enrollment.completed_at).label("completed"),
        )
        .where(active)
        .group_by(Enrollment.course_id)
        .subquery()
    )
    rows = (
        await db.execute(
            select(
                Course,
                User,
                func.coalesce(stats.c.learners, 0),
                func.coalesce(stats.c.completed, 0),
            )
            .join(User, User.id == Course.instructor_id)
            .outerjoin(stats, stats.c.course_id == Course.id)
            .where(Course.status == CourseStatus.PUBLISHED)
        )
    ).all()
    per_course = sorted(
        (
            ReportCourseOut(
                id=course.id,
                title=course.title,
                instructor=f"{instructor.first_name} {instructor.last_name}",
                learners=learners,
                completion_rate=round(done * 100 / learners) if learners else 0,
                revenue_cents=revenue_per_course.get(course.id, 0),
            )
            for course, instructor, learners, done in rows
        ),
        key=lambda r: (-r.learners, r.title),
    )
    return AdminReportsOut(
        monthly=[
            ReportMonthOut(
                month=k,
                enrollments=enrolled.get(k, 0),
                completions=completed.get(k, 0),
                revenue_cents=by_month[k].net_cents,
                new_users=new_users.get(k, 0),
                money=_money(k, by_month[k]),
            )
            for k in keys
        ],
        per_course=per_course,
        totals=_total(by_month.values()),
        per_instructor=per_instructor,
    )


def _money(month: str, cell: Breakdown) -> ReportMoneyOut:
    return ReportMoneyOut(
        month=month,
        sales=cell.sales,
        gross_cents=cell.gross_cents,
        tax_cents=cell.tax_cents,
        refunds=cell.refunds,
        refunds_cents=cell.refunds_cents,
        net_cents=cell.net_cents,
    )


def _total(cells: Iterable[Breakdown]) -> ReportTotalOut:
    total = Breakdown()
    for cell in cells:
        total.add(cell)
    money = _money("", total)
    return ReportTotalOut(**money.model_dump(exclude={"month"}))
