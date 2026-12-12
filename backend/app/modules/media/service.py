"""Dépôts : URL pré-signée, puis vérification du type réel (signature) et de la taille.

Un fichier refusé à la finalisation est supprimé du stockage. Un dépôt resté `pending` plus de
24 h est purgé chaque nuit par le worker.
"""

import math
import re
import unicodedata
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.core.ids import new_id
from app.core.storage import get_storage
from app.modules.catalog.models import MediaUpload, UploadStatus
from app.modules.identity.models import User, UserRole
from app.modules.media.schemas import CompleteIn, CompleteOut, MultipartOut, Purpose, UploadIn, UploadOut

MB = 1024 * 1024
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
RULES: dict[str, tuple[set[str], int]] = {
    "avatar": (IMAGE_TYPES, 5 * MB),
    "image": (IMAGE_TYPES, 5 * MB),  # images du contenu des leçons
    "cover": (IMAGE_TYPES, 5 * MB),
    "resource": ({"application/pdf", "application/zip"}, 50 * MB),
    "video": ({"video/mp4"}, 4 * 1024 * MB),
}
# Variantes envoyées par certains navigateurs.
ALIASES = {"application/x-zip-compressed": "application/zip", "image/jpg": "image/jpeg"}
MULTIPART_THRESHOLD = 100 * MB
PART_SIZE = 64 * MB  # 64 parties au plus pour 4 Go (minimum S3 : 5 Mo)
PUT_TTL = timedelta(minutes=10)
PART_TTL = timedelta(hours=6)  # une vidéo de 4 Go peut demander du temps
PENDING_TTL = timedelta(hours=24)


def _signature_ok(content_type: str, start: bytes) -> bool:
    if content_type == "image/jpeg":
        return start.startswith(b"\xff\xd8\xff")
    if content_type == "image/png":
        return start.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/webp":
        return start[:4] == b"RIFF" and start[8:12] == b"WEBP"
    if content_type == "application/pdf":
        return start.startswith(b"%PDF-")
    if content_type == "application/zip":
        return start.startswith(b"PK\x03\x04")
    if content_type == "video/mp4":
        return start[4:8] == b"ftyp"
    return False


def safe_name(file_name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", file_name).encode("ascii", "ignore").decode()
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", ascii_name).strip("-.")
    return cleaned[-100:] or "fichier"


def unsupported(detail: str) -> ApiError:
    return ApiError("unsupported_media", 415, detail)


async def create_upload(db: AsyncSession, user: User, body: UploadIn) -> UploadOut:
    if body.purpose != "avatar" and user.role not in (UserRole.INSTRUCTOR, UserRole.ADMIN):
        raise ApiError("forbidden", 403, "Seuls les formateurs déposent des fichiers de cours.")
    content_type = ALIASES.get(body.content_type.lower(), body.content_type.lower())
    types, limit = RULES[body.purpose]
    if content_type not in types:
        raise unsupported("Type de fichier non accepté pour cet usage.")
    if body.size_bytes > limit:
        raise unsupported(f"Fichier trop volumineux ({limit // MB} Mo au plus).")
    storage = get_storage()
    upload_id = new_id()
    key = f"uploads/{body.purpose}/{user.id}/{upload_id}/{safe_name(body.file_name)}"
    upload = MediaUpload(
        id=upload_id,
        owner_id=user.id,
        storage_key=key,
        content_type=content_type,
        size_bytes=body.size_bytes,
        status=UploadStatus.PENDING,
        purpose=body.purpose,
        file_name=body.file_name,
    )
    if body.purpose == "video" and body.size_bytes > MULTIPART_THRESHOLD:
        upload.multipart_upload_id = await storage.create_multipart(key, content_type)
        parts = math.ceil(body.size_bytes / PART_SIZE)
        db.add(upload)
        return UploadOut(
            upload_id=upload_id,
            multipart=MultipartOut(
                part_size=PART_SIZE,
                part_urls=[
                    storage.presign_part(key, upload.multipart_upload_id, n, PART_TTL)
                    for n in range(1, parts + 1)
                ],
            ),
        )
    db.add(upload)
    return UploadOut(
        upload_id=upload_id, url=storage.presign_put(key, content_type, body.size_bytes, PUT_TTL)
    )


async def complete_upload(
    db: AsyncSession, user: User, upload_id: uuid.UUID, body: CompleteIn
) -> CompleteOut:
    upload = await db.get(MediaUpload, upload_id, with_for_update=True)
    if upload is None or upload.owner_id != user.id:
        raise not_found("Dépôt")
    if upload.status is UploadStatus.READY:
        return CompleteOut(upload_id=upload.id, status="ready", size_bytes=upload.size_bytes or 0)
    storage = get_storage()
    if upload.multipart_upload_id:
        if not body.parts:
            raise validation_error("Indiquez les parties déposées.", "parts")
        await storage.complete_multipart(
            upload.storage_key, upload.multipart_upload_id, [(p.part_number, p.etag) for p in body.parts]
        )
    size = await storage.size(upload.storage_key)
    if size is None:
        raise validation_error("Le fichier n'a pas encore été déposé.", "uploadId")
    _, limit = RULES[upload.purpose]
    start = await storage.read_start(upload.storage_key)
    if size > limit or size != upload.size_bytes or not _signature_ok(upload.content_type, start):
        # Fichier différent de celui annoncé : supprimé, le dépôt est à recommencer.
        await storage.delete(upload.storage_key)
        await db.delete(upload)
        await db.commit()
        raise unsupported("Le contenu du fichier ne correspond pas au type ou à la taille annoncés.")
    upload.status = UploadStatus.READY
    upload.size_bytes = size
    upload.multipart_upload_id = None
    return CompleteOut(upload_id=upload.id, status="ready", size_bytes=size)


async def ready_upload(
    db: AsyncSession, user: User, upload_id: uuid.UUID, purpose: Purpose, field: str
) -> MediaUpload:
    """Dépôt finalisé par cet utilisateur, pour cet usage ; sinon `validation_error` sur `field`."""
    upload = await db.get(MediaUpload, upload_id)
    if (
        upload is None
        or upload.owner_id != user.id
        or upload.purpose != purpose
        or upload.status is not UploadStatus.READY
    ):
        raise validation_error("Fichier inconnu, pas encore finalisé ou destiné à un autre usage.", field)
    return upload


async def purge_pending(db: AsyncSession, now: datetime | None = None) -> int:
    """Supprime les dépôts restés `pending` plus de 24 h (stockage puis base)."""
    limit = (now or datetime.now(UTC)) - PENDING_TTL
    stale = list(
        await db.scalars(
            select(MediaUpload).where(
                MediaUpload.status == UploadStatus.PENDING, MediaUpload.created_at < limit
            )
        )
    )
    if not stale:
        return 0
    storage = get_storage()
    for upload in stale:
        if upload.multipart_upload_id:
            await storage.abort_multipart(upload.storage_key, upload.multipart_upload_id)
        if await storage.size(upload.storage_key) is not None:
            await storage.delete(upload.storage_key)
        await db.delete(upload)
    return len(stale)
