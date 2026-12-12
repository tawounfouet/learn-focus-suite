"""Schémas de la modération des cours (docs/API.md, section 5)."""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.modules.catalog.schemas import CourseCardOut
from app.modules.identity.schemas import CamelModel

Decision = Literal["publish", "reject", "unpublish", "approve_revision"]
# Identifiant de vidéo YouTube : 11 caractères.
YoutubeId = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9_-]{11}$")]


class PendingYoutubeOut(CamelModel):
    video_id: uuid.UUID
    lesson_title: str
    # Fichier à publier sur la chaîne LearnHub ; URL pré-signée R2 au jalon J4.
    download_url: str | None = None


class ModerationCourseOut(CourseCardOut):
    review_note: str | None = None
    revision_requested_at: datetime | None = None
    pending_youtube: list[PendingYoutubeOut] = Field(default_factory=list)


class YoutubeIdIn(CamelModel):
    video_id: uuid.UUID
    youtube_id: YoutubeId


class ModerationIn(CamelModel):
    decision: Decision
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None
    youtube_ids: list[YoutubeIdIn] = Field(default_factory=list, max_length=100)
