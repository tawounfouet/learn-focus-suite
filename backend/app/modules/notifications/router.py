"""Routes des notifications in-app (docs/API.md, section 3)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.modules.identity.deps import CurrentAuth
from app.modules.notifications import service
from app.modules.notifications.schemas import NotificationPage

router = APIRouter(tags=["Notifications"])


@router.get("/me/notifications", response_model=NotificationPage)
async def list_notifications(
    auth: CurrentAuth, db: DbSession, cursor: Annotated[str | None, Query(max_length=200)] = None
) -> NotificationPage:
    return await service.list_notifications(db, auth.user, cursor)


@router.post("/notifications/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(notification_id: uuid.UUID, auth: CurrentAuth, db: DbSession) -> None:
    await service.mark_read(db, auth.user, notification_id)


@router.post("/me/notifications/read-all", status_code=status.HTTP_204_NO_CONTENT)
async def mark_all_read(auth: CurrentAuth, db: DbSession) -> None:
    await service.mark_all_read(db, auth.user)
