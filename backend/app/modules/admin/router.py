"""Routes d'administration (docs/API.md, section 5)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.core.db import DbSession
from app.core.mail import Mailer, get_mailer
from app.core.tasks import Tasks
from app.modules.admin import moderation, users
from app.modules.admin.schemas import (
    AdminUserOut,
    AdminUserPage,
    ModerationCourseOut,
    ModerationIn,
    NewUserIn,
    UserPatchIn,
)
from app.modules.identity.deps import AdminAuth
from app.modules.identity.models import UserRole, UserStatus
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


@router.get("/users", response_model=AdminUserPage)
async def list_users(
    auth: AdminAuth,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=100)] = None,
    role: UserRole | None = None,
    user_status: Annotated[UserStatus | None, Query(alias="status")] = None,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
) -> AdminUserPage:
    return await users.list_users(db, q=q, role=role, status=user_status, cursor=cursor)


@router.post("/users", response_model=AdminUserOut, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: NewUserIn,
    auth: AdminAuth,
    db: DbSession,
    tasks: Tasks,
    mailer: Annotated[Mailer, Depends(get_mailer)],
) -> AdminUserOut:
    return await users.create_user(db, auth.user, body, tasks, mailer)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user(user_id: uuid.UUID, body: UserPatchIn, auth: AdminAuth, db: DbSession) -> AdminUserOut:
    return await users.update_user(db, auth.user, user_id, body)
