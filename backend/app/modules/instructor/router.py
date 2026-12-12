"""Routes de l'éditeur de cours (docs/API.md, section 4)."""

import uuid

from fastapi import APIRouter, status

from app.core.db import DbSession
from app.modules.identity.deps import InstructorAuth
from app.modules.instructor import service
from app.modules.instructor.schemas import CourseDraftIn, CourseDraftOut, InstructorCourseOut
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
