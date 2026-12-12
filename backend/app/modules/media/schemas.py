"""Schémas des dépôts de fichiers (docs/API.md, section 4)."""

import uuid
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.modules.identity.schemas import CamelModel

Purpose = Literal["avatar", "cover", "image", "resource", "video"]


class UploadIn(CamelModel):
    purpose: Purpose
    content_type: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
    size_bytes: int = Field(gt=0)
    file_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class MultipartOut(CamelModel):
    part_size: int
    part_urls: list[str]


class UploadOut(CamelModel):
    upload_id: uuid.UUID
    url: str | None = None  # dépôt simple : PUT direct, valable 10 minutes
    multipart: MultipartOut | None = None  # vidéos de plus de 100 Mo


class PartIn(CamelModel):
    part_number: int = Field(ge=1, le=10_000)
    etag: Annotated[str, StringConstraints(max_length=200)]


class CompleteIn(CamelModel):
    parts: list[PartIn] | None = Field(default=None, max_length=10_000)


class CompleteOut(CamelModel):
    upload_id: uuid.UUID
    status: Literal["ready"]
    size_bytes: int
