"""Routes de l'apprentissage : inscriptions, leçons, lecture des vidéos (docs/API.md, sections 2 et 3)."""

import uuid

from fastapi import APIRouter, Request, Response, status

from app.core.db import DbSession
from app.core.rate_limit import client_ip, limiter
from app.modules.catalog.models import Course
from app.modules.catalog.schemas import CourseCardOut
from app.modules.identity.deps import CurrentAuth, OptionalAuth, VerifiedAuth
from app.modules.learning import certificates, service
from app.modules.learning.schemas import (
    CertificateDetailOut,
    CertificateOut,
    CertificateVerificationOut,
    CompletionIn,
    CompletionOut,
    DashboardOut,
    EnrollmentCreatedOut,
    LastLessonIn,
    LessonOut,
    PlaybackOut,
    QuizAttemptIn,
    QuizAttemptOut,
)
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import NotifierDep

router = APIRouter(tags=["Apprentissage"])


@router.post(
    "/courses/{course_id}/enrollments",
    response_model=EnrollmentCreatedOut,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"model": EnrollmentCreatedOut, "description": "Déjà inscrit"}},
)
async def enroll(
    course_id: uuid.UUID, auth: VerifiedAuth, db: DbSession, response: Response, notifier: NotifierDep
) -> EnrollmentCreatedOut:
    enrollment, created = await service.enroll_free(db, auth.user, course_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    else:
        course = await db.get(Course, course_id)
        if course is not None:
            await notifier.send(
                auth.user,
                kind=NotificationKind.SUCCESS,
                title="Inscription confirmée",
                message=f"Vous êtes inscrit au cours « {course.title} ». Bonne formation !",
                link=f"/courses/{course.slug}",
            )
    return EnrollmentCreatedOut(
        id=enrollment.id,
        course_id=enrollment.course_id,
        status=enrollment.status.value,
        enrolled_at=enrollment.enrolled_at,
    )


@router.get("/me/courses", response_model=list[CourseCardOut])
async def my_courses(auth: CurrentAuth, db: DbSession) -> list[CourseCardOut]:
    return await service.list_my_courses(db, auth.user)


@router.get("/courses/{course_ref}/lessons/{lesson_id}", response_model=LessonOut)
async def get_lesson(course_ref: str, lesson_id: uuid.UUID, auth: OptionalAuth, db: DbSession) -> LessonOut:
    return await service.get_lesson(db, course_ref, lesson_id, auth.user if auth else None)


@router.post("/lessons/{lesson_id}/playback", response_model=PlaybackOut)
async def playback(lesson_id: uuid.UUID, auth: OptionalAuth, db: DbSession) -> PlaybackOut:
    return await service.playback(db, lesson_id, auth.user if auth else None)


@router.put("/me/courses/{course_ref}/last-lesson", status_code=status.HTTP_204_NO_CONTENT)
async def set_last_lesson(course_ref: str, body: LastLessonIn, auth: CurrentAuth, db: DbSession) -> None:
    await service.set_last_lesson(db, auth.user, course_ref, body.lesson_id)


@router.post("/lessons/{lesson_id}/quiz-attempts", response_model=QuizAttemptOut)
async def quiz_attempt(
    lesson_id: uuid.UUID, body: QuizAttemptIn, auth: CurrentAuth, db: DbSession
) -> QuizAttemptOut:
    return await service.grade_quiz(db, lesson_id, auth.user, body)


@router.put("/me/courses/{course_ref}/lessons/{lesson_id}/completion", response_model=CompletionOut)
async def set_completion(
    course_ref: str,
    lesson_id: uuid.UUID,
    body: CompletionIn,
    auth: CurrentAuth,
    db: DbSession,
    notifier: NotifierDep,
) -> CompletionOut:
    return await service.set_completion(
        db, auth.user, course_ref, lesson_id, body.completed, notifier=notifier
    )


@router.get("/me/dashboard", response_model=DashboardOut)
async def dashboard(auth: CurrentAuth, db: DbSession) -> DashboardOut:
    return await service.learner_dashboard(db, auth.user)


# ---------- Certificats ----------


@router.get("/me/certificates", response_model=list[CertificateOut])
async def my_certificates(auth: CurrentAuth, db: DbSession) -> list[CertificateOut]:
    return await certificates.list_certificates(db, auth.user)


@router.get("/certificates/verify/{code}", response_model=CertificateVerificationOut)
async def verify_certificate(code: str, request: Request, db: DbSession) -> CertificateVerificationOut:
    # Codes séquentiels (LH-AAAA-NNNNN) : la limite empêche de parcourir les numéros pour lister des noms.
    await limiter.hit(f"verify:{client_ip(request)}", limit=30, window_s=60)
    return await certificates.verify(db, code)


@router.get("/certificates/{certificate_id}", response_model=CertificateDetailOut)
async def get_certificate(
    certificate_id: uuid.UUID, auth: CurrentAuth, db: DbSession
) -> CertificateDetailOut:
    return await certificates.get_certificate(db, certificate_id, auth.user)


@router.get(
    "/certificates/{certificate_id}/pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "Certificat au format PDF"}},
)
async def certificate_pdf(certificate_id: uuid.UUID, auth: CurrentAuth, db: DbSession) -> Response:
    content, filename = await certificates.certificate_pdf(db, certificate_id, auth.user)
    return Response(
        content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
