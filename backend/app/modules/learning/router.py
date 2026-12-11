"""Routes de l'apprentissage : inscriptions, leçons, lecture des vidéos (docs/API.md, sections 2 et 3)."""

import uuid

from fastapi import APIRouter, Response, status

from app.core.db import DbSession
from app.modules.catalog.schemas import CourseCardOut
from app.modules.identity.deps import CurrentAuth, OptionalAuth, VerifiedAuth
from app.modules.learning import service
from app.modules.learning.schemas import (
    CompletionIn,
    CompletionOut,
    EnrollmentCreatedOut,
    LastLessonIn,
    LessonOut,
    PlaybackOut,
    QuizAttemptIn,
    QuizAttemptOut,
)

router = APIRouter(tags=["Apprentissage"])


@router.post(
    "/courses/{course_id}/enrollments",
    response_model=EnrollmentCreatedOut,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"model": EnrollmentCreatedOut, "description": "Déjà inscrit"}},
)
async def enroll(
    course_id: uuid.UUID, auth: VerifiedAuth, db: DbSession, response: Response
) -> EnrollmentCreatedOut:
    enrollment, created = await service.enroll_free(db, auth.user, course_id)
    if not created:
        response.status_code = status.HTTP_200_OK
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
    course_ref: str, lesson_id: uuid.UUID, body: CompletionIn, auth: CurrentAuth, db: DbSession
) -> CompletionOut:
    return await service.set_completion(db, auth.user, course_ref, lesson_id, body.completed)
