"""Stockage des fichiers par l'API S3 (Cloudflare R2 ; s3rver ou MinIO en local).

Les fichiers ne transitent jamais par l'API : le navigateur les dépose et les lit par URL
pré-signée. Le calcul d'une URL pré-signée est local (aucun appel réseau) ; les autres opérations
passent par un fil d'exécution pour ne pas bloquer la boucle asynchrone.
"""

import asyncio
import contextlib
from datetime import timedelta
from functools import lru_cache
from typing import TYPE_CHECKING
from urllib.parse import quote

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import get_settings
from app.core.errors import ApiError

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client

STATIC_PREFIX = "/"  # fichier statique servi par le front (données de démonstration)


class Storage:
    def __init__(self) -> None:
        settings = get_settings()
        secret = settings.s3_secret_key.get_secret_value() if settings.s3_secret_key else ""
        self.bucket = settings.s3_bucket
        self.client: S3Client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=secret,
            region_name=settings.s3_region,
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        )

    # ---------- URL pré-signées (calcul local) ----------

    def presign_put(self, key: str, content_type: str, size: int, expires: timedelta) -> str:
        # Type et taille sont signés : R2 refuse un fichier différent de celui annoncé.
        return self.client.generate_presigned_url(
            "put_object",
            Params={"Bucket": self.bucket, "Key": key, "ContentType": content_type, "ContentLength": size},
            ExpiresIn=int(expires.total_seconds()),
        )

    def presign_part(self, key: str, upload_id: str, part: int, expires: timedelta) -> str:
        return self.client.generate_presigned_url(
            "upload_part",
            Params={"Bucket": self.bucket, "Key": key, "UploadId": upload_id, "PartNumber": part},
            ExpiresIn=int(expires.total_seconds()),
        )

    def presign_get(self, key: str, expires: timedelta, download_name: str | None = None) -> str:
        params: dict[str, str] = {"Bucket": self.bucket, "Key": key}
        if download_name:
            params["ResponseContentDisposition"] = f"attachment; filename*=UTF-8''{quote(download_name)}"
        return self.client.generate_presigned_url(
            "get_object", Params=params, ExpiresIn=int(expires.total_seconds())
        )

    # ---------- Opérations réseau ----------

    async def create_multipart(self, key: str, content_type: str) -> str:
        response = await asyncio.to_thread(
            self.client.create_multipart_upload, Bucket=self.bucket, Key=key, ContentType=content_type
        )
        return response["UploadId"]

    async def complete_multipart(self, key: str, upload_id: str, parts: list[tuple[int, str]]) -> None:
        await asyncio.to_thread(
            self.client.complete_multipart_upload,
            Bucket=self.bucket,
            Key=key,
            UploadId=upload_id,
            MultipartUpload={"Parts": [{"PartNumber": n, "ETag": etag} for n, etag in sorted(parts)]},
        )

    async def abort_multipart(self, key: str, upload_id: str) -> None:
        # Déjà terminé, ou non pris en charge par le serveur local : sans conséquence.
        with contextlib.suppress(ClientError):
            await asyncio.to_thread(
                self.client.abort_multipart_upload, Bucket=self.bucket, Key=key, UploadId=upload_id
            )

    async def size(self, key: str) -> int | None:
        """Taille du fichier, ou None s'il n'existe pas."""
        try:
            head = await asyncio.to_thread(self.client.head_object, Bucket=self.bucket, Key=key)
        except ClientError:
            return None
        return int(head["ContentLength"])

    async def read_start(self, key: str, length: int = 16) -> bytes:
        response = await asyncio.to_thread(
            self.client.get_object, Bucket=self.bucket, Key=key, Range=f"bytes=0-{length - 1}"
        )
        return response["Body"].read()

    async def delete(self, key: str) -> None:
        await asyncio.to_thread(self.client.delete_object, Bucket=self.bucket, Key=key)


@lru_cache
def _storage() -> Storage:
    return Storage()


def get_storage() -> Storage:
    if not get_settings().storage_enabled:
        raise ApiError("storage_unavailable", 503, "Le stockage des fichiers n'est pas configuré.")
    return _storage()


def media_url(key: str | None, expires: timedelta, download_name: str | None = None) -> str | None:
    """URL de lecture d'un fichier : statique (démonstration) ou pré-signée."""
    if not key:
        return None
    if key.startswith(STATIC_PREFIX):
        return key
    if not get_settings().storage_enabled:
        return None
    return _storage().presign_get(key, expires, download_name)
