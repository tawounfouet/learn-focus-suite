"""Routes des dépôts de fichiers (docs/API.md, section 4)."""

import uuid

from fastapi import APIRouter, status

from app.core.db import DbSession
from app.core.rate_limit import limiter
from app.modules.identity.deps import CurrentAuth
from app.modules.media import service
from app.modules.media.schemas import CompleteIn, CompleteOut, UploadIn, UploadOut

router = APIRouter(prefix="/uploads", tags=["Fichiers"])


@router.post("", response_model=UploadOut, status_code=status.HTTP_201_CREATED)
async def create_upload(body: UploadIn, auth: CurrentAuth, db: DbSession) -> UploadOut:
    await limiter.hit(f"upload:{auth.user.id}", limit=60, window_s=3600)
    return await service.create_upload(db, auth.user, body)


@router.post("/{upload_id}/complete", response_model=CompleteOut)
async def complete_upload(
    upload_id: uuid.UUID, body: CompleteIn, auth: CurrentAuth, db: DbSession
) -> CompleteOut:
    return await service.complete_upload(db, auth.user, upload_id, body)
