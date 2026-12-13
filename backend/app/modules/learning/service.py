"""Inscriptions, accès aux leçons et lecture des vidéos (docs/API.md, sections 2 et 3)."""

import uuid
from calendar import monthrange
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.core.ids import new_id
from app.core.storage import media_url
from app.modules.catalog.content import signed_content
from app.modules.catalog.models import (
    Course,
    CourseStatus,
    Lesson,
    LessonAccess,
    QuizQuestion,
    Resource,
    Video,
    VideoTier,
)
from app.modules.catalog.schemas import CourseCardOut
from app.modules.catalog.service import (
    can_view,
    completed_lessons,
    course_out,
    find_course,
    find_enrollment,
    learner_count_subquery,
    ordered_lessons,
    progress_by_course,
    public_user_out,
)
from app.modules.identity.models import User, UserRole
from app.modules.identity.service import utcnow
from app.modules.learning.certificates import issue_certificate
from app.modules.learning.models import (
    ActivityDaily,
    Certificate,
    Enrollment,
    EnrollmentStatus,
    LessonProgress,
)
from app.modules.learning.schemas import (
    CompletionOut,
    DashboardOut,
    DashboardOverviewOut,
    EnrolledPlaybackOut,
    LessonOut,
    LessonVideoOut,
    MonthlyHoursOut,
    PublicPlaybackOut,
    QuizAttemptIn,
    QuizAttemptOut,
    QuizQuestionOut,
    QuizResultOut,
    ResourceOut,
)
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier

PLAYBACK_TTL = timedelta(hours=2)


def _is_free(course: Course) -> bool:
    return not course.price_cents


# ---------- Inscriptions ----------


async def enroll_free(db: AsyncSession, user: User, course_id: uuid.UUID) -> tuple[Enrollment, bool]:
    """Inscription à un cours gratuit publié (R2). Idempotente : renvoie (inscription, créée ?)."""
    course = await db.get(Course, course_id)
    if course is None or course.status is not CourseStatus.PUBLISHED:
        raise not_found("Cours")
    if not _is_free(course):
        raise ApiError("payment_required", 402, "Ce cours est payant : passez par le paiement.")

    # Une seule ligne par apprenant et par cours, même sous des requêtes simultanées.
    inserted = await db.scalar(
        insert(Enrollment)
        .values(id=new_id(), user_id=user.id, course_id=course.id)
        .on_conflict_do_nothing(index_elements=[Enrollment.user_id, Enrollment.course_id])
        .returning(Enrollment.id)
    )
    enrollment = await find_enrollment(db, user, course.id)
    if enrollment is None:  # impossible : la ligne vient d'être créée ou existait
        raise ApiError("internal_error", 500)
    await db.refresh(enrollment)
    if inserted is None and enrollment.status is EnrollmentStatus.REVOKED:
        # Inscription révoquée (remboursement) puis nouvelle inscription gratuite : réactivée.
        enrollment.status = EnrollmentStatus.ACTIVE
        enrollment.revoked_at = None
        enrollment.last_activity_at = utcnow()
        return enrollment, True
    return enrollment, inserted is not None


async def list_my_courses(db: AsyncSession, user: User) -> list[CourseCardOut]:
    """Inscriptions actives, la plus récemment suivie en premier."""
    stats = (
        select(
            Lesson.course_id.label("course_id"),
            func.count(Lesson.id).label("lesson_count"),
            func.coalesce(func.sum(Lesson.duration_min), 0).label("duration_min"),
        )
        .group_by(Lesson.course_id)
        .subquery()
    )
    learners = learner_count_subquery().subquery()
    rows = (
        await db.execute(
            select(
                Enrollment,
                Course,
                User,
                func.coalesce(stats.c.lesson_count, 0),
                func.coalesce(stats.c.duration_min, 0),
                func.coalesce(learners.c.learner_count, 0),
            )
            .join(Course, Course.id == Enrollment.course_id)
            .join(User, User.id == Course.instructor_id)
            .outerjoin(stats, stats.c.course_id == Course.id)
            .outerjoin(learners, learners.c.course_id == Course.id)
            .where(Enrollment.user_id == user.id, Enrollment.status == EnrollmentStatus.ACTIVE)
            .order_by(Enrollment.last_activity_at.desc(), Enrollment.id)
        )
    ).all()
    progress = await progress_by_course(db, [row[0] for row in rows])
    return [
        CourseCardOut(
            course=course_out(course),
            instructor=public_user_out(instructor),
            lesson_count=lesson_count,
            duration_min=duration,
            learner_count=count,
            **progress[course.id],
        )
        for enrollment, course, instructor, lesson_count, duration, count in rows
    ]


async def remember_lesson(db: AsyncSession, enrollment: Enrollment, lesson_id: uuid.UUID) -> None:
    enrollment.last_lesson_id = lesson_id
    enrollment.last_activity_at = utcnow()


# ---------- Accès aux leçons ----------


async def _load_lesson(db: AsyncSession, course_ref: str, lesson_id: uuid.UUID) -> tuple[Course, Lesson]:
    course = await find_course(db, course_ref)
    lesson = await db.get(Lesson, lesson_id)
    if course is None or lesson is None or lesson.course_id != course.id:
        raise not_found("Leçon")
    return course, lesson


async def _check_access(
    db: AsyncSession, course: Course, lesson: Lesson, viewer: User | None
) -> Enrollment | None:
    """Leçon publique d'un cours publié : tout le monde. Sinon : inscrit actif, formateur du cours, admin.
    Renvoie l'inscription active de l'appelant, s'il en a une."""
    enrollment = await find_enrollment(db, viewer, course.id)
    active = enrollment if enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE else None
    if not can_view(course, viewer, enrollment):
        raise not_found("Leçon")
    if course.status is CourseStatus.PUBLISHED and lesson.access is LessonAccess.PUBLIC:
        return active
    if viewer is None:
        raise ApiError("unauthenticated", 401, "Connectez-vous pour suivre cette leçon.")
    if active is not None or viewer.role is UserRole.ADMIN or viewer.id == course.instructor_id:
        return active
    raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour suivre cette leçon.")


def _resource_url(resource: Resource) -> str | None:
    """Lien externe, fichier statique (démonstration) ou fichier déposé : URL pré-signée de 2 h,
    téléchargé sous son nom."""
    if resource.url:
        return resource.url
    return media_url(resource.storage_key, PLAYBACK_TTL, download_name=resource.name)


async def get_lesson(
    db: AsyncSession, course_ref: str, lesson_id: uuid.UUID, viewer: User | None
) -> LessonOut:
    course, lesson = await _load_lesson(db, course_ref, lesson_id)
    enrollment = await _check_access(db, course, lesson, viewer)
    if enrollment is not None:
        # Remplace PUT /me/courses/{id}/last-lesson pour un apprenant inscrit.
        await remember_lesson(db, enrollment, lesson.id)

    order = [item.id for item in await ordered_lessons(db, course.id)]
    index = order.index(lesson.id)
    questions = await db.scalars(
        select(QuizQuestion).where(QuizQuestion.lesson_id == lesson.id).order_by(QuizQuestion.position)
    )
    resources = await db.scalars(
        select(Resource).where(Resource.lesson_id == lesson.id).order_by(Resource.id)
    )
    video = await db.get(Video, lesson.video_id) if lesson.video_id else None
    return LessonOut(
        id=lesson.id,
        course_id=course.id,
        module_id=lesson.module_id,
        title=lesson.title,
        type=lesson.type,
        access=lesson.access,
        duration_min=lesson.duration_min,
        summary=lesson.summary,
        content=signed_content(lesson.content),
        quiz=[QuizQuestionOut(id=q.id, prompt=q.prompt, options=q.options) for q in questions],
        resources=[
            ResourceOut(id=r.id, name=r.name, kind=r.kind, url=url, size_bytes=r.size_bytes)
            for r in resources
            if (url := _resource_url(r)) is not None
        ],
        video=LessonVideoOut(tier=video.tier, duration_s=video.duration_s) if video else None,
        prev_lesson_id=order[index - 1] if index > 0 else None,
        next_lesson_id=order[index + 1] if index + 1 < len(order) else None,
    )


async def playback(
    db: AsyncSession, lesson_id: uuid.UUID, viewer: User | None
) -> PublicPlaybackOut | EnrolledPlaybackOut:
    lesson = await db.get(Lesson, lesson_id)
    course = await db.get(Course, lesson.course_id) if lesson else None
    if lesson is None or course is None or lesson.video_id is None:
        raise not_found("Vidéo")
    enrollment = await _check_access(db, course, lesson, viewer)
    video = await db.get(Video, lesson.video_id)
    if video is None:
        raise not_found("Vidéo")
    # Une leçon publique peut porter une vidéo réservée aux inscrits : le niveau de la vidéo compte aussi.
    privileged = viewer is not None and (viewer.role is UserRole.ADMIN or viewer.id == course.instructor_id)
    if video.tier is not VideoTier.PUBLIC and enrollment is None and not privileged:
        if viewer is None:
            raise ApiError("unauthenticated", 401, "Connectez-vous pour voir cette vidéo.")
        raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour voir cette vidéo.")
    if video.tier is VideoTier.PUBLIC and video.youtube_id:
        return PublicPlaybackOut(tier="public", youtube_id=video.youtube_id)
    if video.tier is VideoTier.ENROLLED and (url := media_url(video.storage_key, PLAYBACK_TTL)):
        # Fichier statique (démonstration) ou URL pré-signée de 2 h.
        return EnrolledPlaybackOut(tier="enrolled", url=url, expires_at=utcnow() + PLAYBACK_TTL)
    # Vidéo publique pas encore publiée sur YouTube, ou protégée (Bunny, v1.1) : pas encore lisible.
    raise not_found("Vidéo")


async def set_last_lesson(db: AsyncSession, user: User, course_ref: str, lesson_id: uuid.UUID) -> None:
    course, lesson = await _load_lesson(db, course_ref, lesson_id)
    enrollment = await find_enrollment(db, user, course.id)
    if enrollment is None or enrollment.status is not EnrollmentStatus.ACTIVE:
        raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour suivre votre progression.")
    await remember_lesson(db, enrollment, lesson.id)


async def grade_quiz(
    db: AsyncSession, lesson_id: uuid.UUID, viewer: User, attempt: QuizAttemptIn
) -> QuizAttemptOut:
    """Correction côté serveur : inscrit actif, formateur du cours ou admin. Une question sans réponse
    compte comme fausse ; une réponse à une question d'une autre leçon est refusée."""
    lesson = await db.get(Lesson, lesson_id)
    course = await db.get(Course, lesson.course_id) if lesson else None
    if lesson is None or course is None:
        raise not_found("Leçon")
    enrollment = await find_enrollment(db, viewer, course.id)
    active = enrollment is not None and enrollment.status is EnrollmentStatus.ACTIVE
    if not can_view(course, viewer, enrollment):
        raise not_found("Leçon")
    if not (active or viewer.role is UserRole.ADMIN or viewer.id == course.instructor_id):
        raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour répondre au quiz.")

    questions = list(
        await db.scalars(
            select(QuizQuestion).where(QuizQuestion.lesson_id == lesson.id).order_by(QuizQuestion.position)
        )
    )
    if not questions:
        raise not_found("Quiz")
    known = {q.id for q in questions}
    chosen: dict[uuid.UUID, int] = {}
    for answer in attempt.answers:
        if answer.question_id not in known:
            raise validation_error("Question inconnue pour cette leçon.", "answers")
        chosen[answer.question_id] = answer.option_index
    results = [
        QuizResultOut(
            question_id=q.id,
            correct=chosen.get(q.id) == q.answer_index,
            answer_index=q.answer_index,
            explanation=q.explanation,
        )
        for q in questions
    ]
    return QuizAttemptOut(score=sum(r.correct for r in results), total=len(results), results=results)


# ---------- Progression (R4 à R7) ----------


def user_zone(user: User) -> ZoneInfo:
    """Fuseau de l'utilisateur ; Europe/Paris s'il est inconnu."""
    try:
        return ZoneInfo(user.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("Europe/Paris")


def local_day(user: User, moment: datetime) -> date:
    """Date locale de l'utilisateur à cet instant (R5)."""
    return moment.astimezone(user_zone(user)).date()


async def set_completion(
    db: AsyncSession,
    user: User,
    course_ref: str,
    lesson_id: uuid.UUID,
    completed: bool,
    *,
    notifier: Notifier,
) -> CompletionOut:
    """Coche ou décoche une leçon (R4 à R6).

    - Première validation : les minutes de la leçon s'ajoutent au jour local de l'utilisateur (R5),
      une seule fois : décocher puis recocher ne les compte pas de nouveau.
    - Toutes les leçons terminées : le cours est terminé une seule fois (`courseCompleted`).
    - Décocher efface l'achèvement du cours ; le certificat, lui, sera conservé (R6, lot 4).
    """
    course, lesson = await _load_lesson(db, course_ref, lesson_id)
    # Verrou de l'inscription : deux validations simultanées ne terminent pas le cours deux fois.
    enrollment = await db.scalar(
        select(Enrollment)
        .where(Enrollment.user_id == user.id, Enrollment.course_id == course.id)
        .with_for_update()
    )
    if enrollment is None or enrollment.status is not EnrollmentStatus.ACTIVE:
        raise ApiError("forbidden", 403, "Inscrivez-vous au cours pour suivre votre progression.")

    now = utcnow()
    if completed:
        inserted = await db.scalar(
            insert(LessonProgress)
            .values(enrollment_id=enrollment.id, lesson_id=lesson.id, completed_at=now)
            .on_conflict_do_nothing()
            .returning(LessonProgress.lesson_id)
        )
        # Minutes comptées une seule fois par leçon (R5), même après un décochage.
        if inserted is not None and lesson.id not in enrollment.credited_lesson_ids:
            enrollment.credited_lesson_ids = [*enrollment.credited_lesson_ids, lesson.id]
            await db.execute(
                insert(ActivityDaily)
                .values(user_id=user.id, day=local_day(user, now), minutes=lesson.duration_min)
                .on_conflict_do_update(
                    index_elements=[ActivityDaily.user_id, ActivityDaily.day],
                    set_={"minutes": ActivityDaily.minutes + lesson.duration_min},
                )
            )
    else:
        await db.execute(
            delete(LessonProgress).where(
                LessonProgress.enrollment_id == enrollment.id, LessonProgress.lesson_id == lesson.id
            )
        )

    order = [item.id for item in await ordered_lessons(db, course.id)]
    done = (await completed_lessons(db, [enrollment.id])).get(enrollment.id, set())
    all_done = bool(order) and all(i in done for i in order)
    course_completed = False
    certificate_id: uuid.UUID | None = None
    if all_done and enrollment.completed_at is None:
        enrollment.completed_at = now
        course_completed = True
        # Émis une seule fois ; après un décochage puis un nouvel achèvement, le même certificat (R6).
        certificate = await issue_certificate(db, user, course, now)
        certificate_id = certificate.id
        if certificate.issued_at == now:  # nouveau certificat : une seule notification (R14)
            await notifier.send(
                user,
                kind=NotificationKind.SUCCESS,
                title="Certificat obtenu",
                message=f"Félicitations, vous avez terminé le cours « {course.title} ». "
                "Votre certificat est prêt.",
                link=f"/certificates/{certificate.id}",
                email="courseUpdates",
            )
    elif not all_done:
        enrollment.completed_at = None
    enrollment.last_lesson_id = lesson.id
    enrollment.last_activity_at = now

    finished = sum(1 for i in order if i in done)
    return CompletionOut(
        progress=round(finished * 100 / len(order)) if order else 0,
        completed=finished,
        next_lesson_id=next((i for i in order if i not in done), None),
        course_completed=course_completed,
        certificate_id=certificate_id,
    )


async def streak_days(db: AsyncSession, user: User, now: datetime | None = None) -> int:
    """Jours consécutifs avec de l'activité, jusqu'à aujourd'hui (ou hier si rien aujourd'hui), dans le
    fuseau actuel de l'utilisateur (R7). Les jours enregistrés gardent la date locale de l'activité."""
    today = local_day(user, now or utcnow())
    days = set(
        await db.scalars(
            select(ActivityDaily.day).where(
                ActivityDaily.user_id == user.id,
                ActivityDaily.minutes > 0,
                ActivityDaily.day <= today,
                ActivityDaily.day > today - timedelta(days=400),
            )
        )
    )
    cursor = today if today in days else today - timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


# ---------- Tableau de bord apprenant ----------


def _round_half_up(value: Decimal, places: str = "1") -> Decimal:
    return value.quantize(Decimal(places), rounding=ROUND_HALF_UP)


def _month_start(day: date, back: int = 0) -> date:
    index = day.year * 12 + day.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


async def _minutes_between(db: AsyncSession, user: User, start: date, end: date) -> int:
    total = await db.scalar(
        select(func.coalesce(func.sum(ActivityDaily.minutes), 0)).where(
            ActivityDaily.user_id == user.id, ActivityDaily.day >= start, ActivityDaily.day <= end
        )
    )
    return int(total or 0)


async def learner_dashboard(db: AsyncSession, user: User, now: datetime | None = None) -> DashboardOut:
    """Indicateurs de l'apprenant, calculés sur les jours locaux enregistrés (R5, R7)."""
    now = now or utcnow()
    today = local_day(user, now)
    enrollments = list(
        await db.scalars(
            select(Enrollment).where(
                Enrollment.user_id == user.id, Enrollment.status == EnrollmentStatus.ACTIVE
            )
        )
    )
    running = [e for e in enrollments if e.completed_at is None]
    progress = await progress_by_course(db, running)
    percents = [int(str(progress[e.course_id]["progress"])) for e in running if e.course_id in progress]
    average = int(_round_half_up(Decimal(sum(percents)) / len(percents), "1")) if percents else 0

    # Mois en cours jusqu'à aujourd'hui, comparé à la même période du mois précédent.
    month_start = today.replace(day=1)
    prev_start = _month_start(today, 1)
    prev_end = prev_start.replace(day=min(today.day, monthrange(prev_start.year, prev_start.month)[1]))
    minutes = await _minutes_between(db, user, month_start, today)
    previous = await _minutes_between(db, user, prev_start, prev_end)
    trend = int(_round_half_up(Decimal(minutes - previous) * 100 / previous, "1")) if previous else None

    first = _month_start(today, 5)
    rows = await db.execute(
        select(ActivityDaily.day, ActivityDaily.minutes).where(
            ActivityDaily.user_id == user.id, ActivityDaily.day >= first, ActivityDaily.day <= today
        )
    )
    by_month: dict[str, int] = {}
    for day, day_minutes in rows.all():  # au plus ~183 lignes
        key = day.strftime("%Y-%m")
        by_month[key] = by_month.get(key, 0) + day_minutes
    monthly = []
    for back in range(5, -1, -1):
        key = _month_start(today, back).strftime("%Y-%m")
        hours = _round_half_up(Decimal(by_month.get(key, 0)) / 60, "0.1")
        monthly.append(MonthlyHoursOut(month=key, hours=float(hours)))

    certificates = await db.scalar(
        select(func.count()).where(Certificate.user_id == user.id, Certificate.revoked_at.is_(None))
    )
    return DashboardOut(
        overview=DashboardOverviewOut(
            in_progress=len(running),
            completed=sum(1 for e in enrollments if e.completed_at is not None),
            average_progress=average,
            minutes_this_month=minutes,
            minutes_trend=trend,
            streak=await streak_days(db, user, now),
            certificates=certificates or 0,
        ),
        monthly_hours=monthly,
    )
