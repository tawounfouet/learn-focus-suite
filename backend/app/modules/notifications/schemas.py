"""Schémas des notifications (docs/API.md, section 3)."""

import uuid
from datetime import datetime
from typing import Literal

from app.modules.identity.schemas import CamelModel


class NotificationOut(CamelModel):
    id: uuid.UUID
    kind: Literal["info", "success", "warning"]
    title: str
    message: str
    link: str | None = None
    created_at: datetime
    read: bool


class NotificationPage(CamelModel):
    items: list[NotificationOut]
    next_cursor: str | None
    unread_count: int
