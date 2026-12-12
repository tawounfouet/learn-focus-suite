"""Routes de l'éditeur de cours (docs/API.md, section 4)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.core.errors import validation_error
from app.core.rate_limit import limiter
from app.modules.identity.deps import InstructorAuth
from app.modules.instructor import dashboard, service, students
from app.modules.instructor.schemas import (
    CourseDraftIn,
    CourseDraftOut,
    InstructorAnalyticsOut,
    InstructorCourseOut,
    InstructorDashboardOut,
    MessageIn,
    StudentPage,
    VideoIn,
    VideoOut,
)
from app.modules.notifications.service import NotifierDep

router = APIRouter(prefix="/instructor", tags=["Formateur"])


@router.get("/courses", response_model=list[InstructorCourseOut])
async def list_courses(auth: InstructorAuth, db: DbSession) -> list[InstructorCourseOut]:
    return await service.list_courses(db, auth.user)


@router.post("/courses", response_model=CourseDraftOut, status_code=status.HTTP_201_CREATED)
async def create_course(body: CourseDraftIn, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await service.create_course(db, auth.user, body)


@router.get("/courses/{course_id}", response_model=CourseDraftOut)
async def get_course(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await service.get_draft(db, auth.user, course_id)


@router.put("/courses/{course_id}", response_model=CourseDraftOut)
async def update_course(
    course_id: uuid.UUID, body: CourseDraftIn, auth: InstructorAuth, db: DbSession
) -> CourseDraftOut:
    return await service.update_course(db, auth.user, course_id, body)


@router.post("/courses/{course_id}/submit", response_model=CourseDraftOut)
async def submit(
    course_id: uuid.UUID, auth: InstructorAuth, db: DbSession, notifier: NotifierDep
) -> CourseDraftOut:
    return await service.submit(db, auth.user, course_id, notifier)


@router.post("/courses/{course_id}/request-review", response_model=CourseDraftOut)
async def request_review(
    course_id: uuid.UUID, auth: InstructorAuth, db: DbSession, notifier: NotifierDep
) -> CourseDraftOut:
    return await service.request_review(db, auth.user, course_id, notifier)


@router.post(
    "/courses/{course_id}/duplicate", response_model=CourseDraftOut, status_code=status.HTTP_201_CREATED
)
async def duplicate(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await service.duplicate(db, auth.user, course_id)


@router.post("/courses/{course_id}/archive", response_model=CourseDraftOut)
async def archive(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await service.set_archived(db, auth.user, course_id, archived=True)


@router.post("/courses/{course_id}/unarchive", response_model=CourseDraftOut)
async def unarchive(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await service.set_archived(db, auth.user, course_id, archived=False)


@router.get("/students", response_model=StudentPage)
async def list_students(
    auth: InstructorAuth,
    db: DbSession,
    course_id: Annotated[uuid.UUID | None, Query(alias="courseId")] = None,
    student_status: Annotated[
        Literal["active", "inactive", "completed"] | None, Query(alias="status")
    ] = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
) -> StudentPage:
    return await students.list_students(
        db, auth.user, course_id=course_id, status=student_status, q=q, cursor=cursor
    )


@router.post("/students/{user_id}/messages", status_code=status.HTTP_202_ACCEPTED)
async def send_message(
    user_id: uuid.UUID, body: MessageIn, auth: InstructorAuth, db: DbSession, notifier: NotifierDep
) -> None:
    await limiter.hit(f"message:{auth.user.id}", limit=30, window_s=3600)
    await students.send_message(db, auth.user, user_id, body, notifier)


@router.get("/dashboard", response_model=InstructorDashboardOut)
async def instructor_dashboard(auth: InstructorAuth, db: DbSession) -> InstructorDashboardOut:
    return await dashboard.dashboard(db, auth.user)


@router.get("/analytics", response_model=InstructorAnalyticsOut)
async def instructor_analytics(
    auth: InstructorAuth, db: DbSession, months: Annotated[int, Query(description="3, 6 ou 12")] = 6
) -> InstructorAnalyticsOut:
    if months not in (3, 6, 12):
        raise validation_error("Période de 3, 6 ou 12 mois.", "months")
    return await dashboard.analytics(db, auth.user, months)


@router.post("/videos", response_model=VideoOut, status_code=status.HTTP_201_CREATED)
async def create_video(body: VideoIn, auth: InstructorAuth, db: DbSession) -> VideoOut:
    return await service.create_video(db, auth.user, body)
