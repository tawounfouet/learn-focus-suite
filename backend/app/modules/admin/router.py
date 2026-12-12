"""Routes d'administration (docs/API.md, section 5)."""

import uuid

from fastapi import APIRouter

from app.core.db import DbSession
from app.modules.admin import moderation
from app.modules.admin.schemas import ModerationCourseOut, ModerationIn
from app.modules.identity.deps import AdminAuth
from app.modules.notifications.service import NotifierDep

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/moderation/courses", response_model=list[ModerationCourseOut])
async def moderation_courses(auth: AdminAuth, db: DbSession) -> list[ModerationCourseOut]:
    return await moderation.list_courses(db)


@router.post("/courses/{course_id}/moderation", response_model=ModerationCourseOut)
async def moderate_course(
    course_id: uuid.UUID, body: ModerationIn, auth: AdminAuth, db: DbSession, notifier: NotifierDep
) -> ModerationCourseOut:
    return await moderation.moderate(db, auth.user, course_id, body, notifier)
