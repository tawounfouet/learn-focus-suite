"""Jalon J4, lot 1 : dépôts de fichiers par URL pré-signée, contrôles à la finalisation, usages."""

import secrets
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import boto3
import httpx
import pytest
from moto import mock_aws
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage as storage_module
from app.core.config import get_settings
from app.core.storage import get_storage
from app.modules.catalog.models import Course, MediaUpload
from app.modules.media import service as media_service
from app.modules.media.garbage import collect_garbage, discard
from app.modules.media.models import StorageGarbage
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
LEARNER = "marie.dupont@example.com"
BUCKET = "learnhub-media-test"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 56
PDF = b"%PDF-1.7\n" + b"x" * 100
MP4 = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 1988


@pytest.fixture
def s3(monkeypatch: pytest.MonkeyPatch) -> Iterator[Any]:
    """Stockage S3 imité par moto, dans le processus."""
    monkeypatch.setenv("LH_S3_ENDPOINT", "https://s3.amazonaws.com")
    monkeypatch.setenv("LH_S3_ACCESS_KEY", "test")
    monkeypatch.setenv("LH_S3_SECRET_KEY", "test")
    monkeypatch.setenv("LH_S3_REGION", "us-east-1")
    monkeypatch.setenv("LH_S3_BUCKET", BUCKET)
    get_settings.cache_clear()
    storage_module._storage.cache_clear()
    with mock_aws():
        client = boto3.client("s3", region_name="us-east-1")
        client.create_bucket(Bucket=BUCKET)
        yield client
    get_settings.cache_clear()
    storage_module._storage.cache_clear()


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _upload(
    client: httpx.AsyncClient,
    headers: dict[str, str],
    s3: Any,
    db: AsyncSession,
    purpose: str,
    content_type: str,
    data: bytes,
    name: str = "fichier",
) -> str:
    """Crée le dépôt, envoie le fichier comme le ferait le navigateur, puis finalise."""
    created = await client.post(
        "/api/v1/uploads",
        json={"purpose": purpose, "contentType": content_type, "sizeBytes": len(data), "fileName": name},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    upload_id: str = created.json()["uploadId"]
    assert "X-Amz-Signature" in created.json()["url"]
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == upload_id))
    s3.put_object(Bucket=BUCKET, Key=key, Body=data, ContentType=content_type)
    done = await client.post(f"/api/v1/uploads/{upload_id}/complete", json={}, headers=headers)
    assert done.status_code == 200, done.text
    assert done.json()["status"] == "ready"
    return upload_id


async def test_uploads_need_storage(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()
    headers = await _as(client, LEARNER)
    body = {"purpose": "avatar", "contentType": "image/png", "sizeBytes": 10, "fileName": "a.png"}
    response = await client.post("/api/v1/uploads", json=body, headers=headers)
    assert response.status_code == 503
    assert response.json()["code"] == "storage_unavailable"


@pytest.mark.usefixtures("seeded")
async def test_avatar_upload_and_profile(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    headers = await _as(client, LEARNER)
    upload_id = await _upload(client, headers, s3, db, "avatar", "image/png", PNG, "Photo d'identité.png")
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == upload_id))
    assert key is not None
    assert key.endswith("/Photo-d-identite.png")

    me = (await client.patch("/api/v1/me", json={"avatarUploadId": upload_id}, headers=headers)).json()
    assert me["avatarUrl"].startswith(f"https://s3.amazonaws.com/{BUCKET}/uploads/avatar/")
    assert "X-Amz-Signature" in me["avatarUrl"]
    me = (await client.patch("/api/v1/me", json={"avatarUploadId": None}, headers=headers)).json()
    assert me["avatarUrl"] is None

    # Une image d'un autre usage, ou non finalisée, est refusée.
    instructor = await _as(client, INSTRUCTOR)
    cover = await _upload(client, instructor, s3, db, "cover", "image/png", PNG)
    response = await client.patch("/api/v1/me", json={"avatarUploadId": cover}, headers=instructor)
    assert response.status_code == 422


@pytest.mark.usefixtures("seeded")
async def test_upload_rules(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    headers = await _as(client, LEARNER)

    async def create(**body: Any) -> httpx.Response:
        payload = {
            "purpose": "avatar",
            "contentType": "image/png",
            "sizeBytes": 10,
            "fileName": "a.png",
            **body,
        }
        return await client.post("/api/v1/uploads", json=payload, headers=headers)

    assert (await create(purpose="cover")).status_code == 403  # réservé aux formateurs
    assert (await create(contentType="image/gif")).json()["code"] == "unsupported_media"
    assert (await create(sizeBytes=6 * 1024 * 1024)).json()["code"] == "unsupported_media"

    # Signature qui ne correspond pas au type annoncé : fichier supprimé, dépôt à recommencer.
    created = (await create(sizeBytes=len(PDF))).json()
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == created["uploadId"]))
    complete = f"/api/v1/uploads/{created['uploadId']}/complete"
    assert (await client.post(complete, json={}, headers=headers)).status_code == 422  # rien n'est déposé
    s3.put_object(Bucket=BUCKET, Key=key, Body=PDF)
    refused = await client.post(complete, json={}, headers=headers)
    assert refused.status_code == 415
    assert s3.list_objects_v2(Bucket=BUCKET).get("KeyCount") == 0
    assert await db.scalar(select(MediaUpload).where(MediaUpload.id == created["uploadId"])) is None

    # Taille différente de celle annoncée.
    created = (await create(sizeBytes=len(PNG) + 1)).json()
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == created["uploadId"]))
    s3.put_object(Bucket=BUCKET, Key=key, Body=PNG)
    response = await client.post(f"/api/v1/uploads/{created['uploadId']}/complete", json={}, headers=headers)
    assert response.status_code == 415

    # Le dépôt d'un autre utilisateur n'existe pas pour lui.
    created = (await create(sizeBytes=len(PNG))).json()
    other = await _as(client, INSTRUCTOR)
    response = await client.post(f"/api/v1/uploads/{created['uploadId']}/complete", json={}, headers=other)
    assert response.status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_cover_and_resource_files(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    headers = await _as(client, INSTRUCTOR)
    python_id = await db.scalar(select(Course.id).where(Course.slug == "python-data-science"))
    draft = (await client.get(f"/api/v1/instructor/courses/{python_id}")).json()
    cover = await _upload(client, headers, s3, db, "cover", "image/png", PNG, "couverture.png")
    pdf = await _upload(client, headers, s3, db, "resource", "application/pdf", PDF, "Fiche résumé.pdf")
    lesson = draft["modules"][0]["lessons"][0]
    body = {
        **{k: draft["course"][k] for k in ("title", "subtitle", "description", "category", "level", "tags")},
        "objectives": draft["course"]["objectives"],
        "priceCents": draft["course"]["priceCents"],
        "coverUploadId": cover,
        "modules": [
            {
                "id": m["id"],
                "title": m["title"],
                "lessons": [
                    {"id": x["id"], "title": x["title"], "type": x["type"], "durationMin": x["durationMin"]}
                    | (
                        {"resources": [{"name": "Fiche résumé", "kind": "pdf", "uploadId": pdf}]}
                        if x["id"] == lesson["id"]
                        else {}
                    )
                    for x in m["lessons"]
                ],
            }
            for m in draft["modules"]
        ],
    }
    saved = await client.put(f"/api/v1/instructor/courses/{python_id}", json=body, headers=headers)
    assert saved.status_code == 200, saved.text
    assert "X-Amz-Signature" in saved.json()["course"]["coverUrl"]
    [resource] = saved.json()["modules"][0]["lessons"][0]["resources"]
    assert resource["hasFile"] is True

    # Fichier téléchargeable par un inscrit, sous son nom, pour 2 heures.
    learner = await _as(client, LEARNER)
    await client.post(f"/api/v1/courses/{python_id}/enrollments", headers=learner)
    detail = (await client.get(f"/api/v1/courses/python-data-science/lessons/{lesson['id']}")).json()
    [file] = detail["resources"]
    assert "response-content-disposition=attachment" in file["url"]
    assert "X-Amz-Expires=7200" in file["url"]
    catalog = (await client.get("/api/v1/courses/python-data-science")).json()
    assert "X-Amz-Signature" in catalog["course"]["coverUrl"]

    # Mauvais type de ressource pour le fichier, puis retour à la couverture par défaut.
    headers = await _as(client, INSTRUCTOR)
    body["modules"][0]["lessons"][0]["resources"] = [{"name": "Archive", "kind": "zip", "uploadId": pdf}]
    assert (
        await client.put(f"/api/v1/instructor/courses/{python_id}", json=body, headers=headers)
    ).status_code == 422
    body["modules"][0]["lessons"][0].pop("resources")
    body["coverUploadId"] = None
    saved = await client.put(f"/api/v1/instructor/courses/{python_id}", json=body, headers=headers)
    assert saved.json()["course"]["coverUrl"] == "/images/courses/default.svg"


@pytest.mark.usefixtures("seeded")
async def test_videos_multipart_playback_and_moderation(
    client: httpx.AsyncClient, db: AsyncSession, s3: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Seuil abaissé : la vidéo de test passe par le dépôt en plusieurs parties (une seule ici).
    monkeypatch.setattr(media_service, "MULTIPART_THRESHOLD", 1000)
    headers = await _as(client, INSTRUCTOR)
    created = await client.post(
        "/api/v1/uploads",
        json={"purpose": "video", "contentType": "video/mp4", "sizeBytes": len(MP4), "fileName": "intro.mp4"},
        headers=headers,
    )
    multipart = created.json()["multipart"]
    assert created.json()["url"] is None
    assert len(multipart["partUrls"]) == 1
    upload = await db.scalar(select(MediaUpload).where(MediaUpload.id == created.json()["uploadId"]))
    assert upload is not None
    assert upload.multipart_upload_id is not None
    part = s3.upload_part(
        Bucket=BUCKET, Key=upload.storage_key, UploadId=upload.multipart_upload_id, PartNumber=1, Body=MP4
    )
    complete = f"/api/v1/uploads/{upload.id}/complete"
    assert (await client.post(complete, json={}, headers=headers)).status_code == 422  # parties manquantes
    done = await client.post(
        complete, json={"parts": [{"partNumber": 1, "etag": part["ETag"]}]}, headers=headers
    )
    assert done.status_code == 200, done.text

    public = await client.post(
        "/api/v1/instructor/videos", json={"tier": "public", "uploadId": str(upload.id)}, headers=headers
    )
    assert public.status_code == 422  # une vidéo publique part sur YouTube
    enrolled = (
        await client.post(
            "/api/v1/instructor/videos",
            json={"tier": "enrolled", "uploadId": str(upload.id)},
            headers=headers,
        )
    ).json()
    assert enrolled["status"] == "ready"
    youtube = (
        await client.post(
            "/api/v1/instructor/videos",
            json={"tier": "public", "uploadId": str(upload.id), "publishToYoutube": True},
            headers=headers,
        )
    ).json()
    assert youtube["status"] == "awaiting_youtube"

    # Placer la vidéo réservée aux inscrits sur une leçon du cours en modération (nlp-avance, à Jean).
    nlp = await db.scalar(select(Course).where(Course.slug == "nlp-avance"))
    assert nlp is not None
    python_id = await db.scalar(select(Course.id).where(Course.slug == "python-data-science"))
    draft = (await client.get(f"/api/v1/instructor/courses/{python_id}")).json()
    lesson = next(x for m in draft["modules"] for x in m["lessons"] if x["type"] == "video")
    body = {
        **{k: draft["course"][k] for k in ("title", "subtitle", "description", "category", "level", "tags")},
        "objectives": draft["course"]["objectives"],
        "priceCents": draft["course"]["priceCents"],
        "modules": [
            {
                "id": m["id"],
                "title": m["title"],
                "lessons": [
                    {"id": x["id"], "title": x["title"], "type": x["type"], "durationMin": x["durationMin"]}
                    | ({"videoId": enrolled["videoId"]} if x["id"] == lesson["id"] else {})
                    for x in m["lessons"]
                ],
            }
            for m in draft["modules"]
        ],
    }
    saved = (await client.put(f"/api/v1/instructor/courses/{python_id}", json=body, headers=headers)).json()
    placed = next(x for m in saved["modules"] for x in m["lessons"] if x["id"] == lesson["id"])
    assert placed["video"] == {
        "id": enrolled["videoId"],
        "tier": "enrolled",
        "status": "ready",
        "youtubeId": None,
    }

    learner = await _as(client, LEARNER)
    await client.post(f"/api/v1/courses/{python_id}/enrollments", headers=learner)
    playback = (await client.post(f"/api/v1/lessons/{lesson['id']}/playback", headers=learner)).json()
    assert playback["tier"] == "enrolled"
    assert "X-Amz-Expires=7200" in playback["url"]

    # La vidéo « à publier sur YouTube » apparaît en modération avec un lien de téléchargement.
    await db.execute(update(Course).where(Course.id == nlp.id).values(status="draft"))
    await db.commit()
    headers = await _as(client, INSTRUCTOR)
    nlp_draft = (await client.get(f"/api/v1/instructor/courses/{nlp.id}")).json()
    first = nlp_draft["modules"][0]["lessons"][0]
    nlp_body = {
        **{
            k: nlp_draft["course"][k]
            for k in ("title", "subtitle", "description", "category", "level", "tags")
        },
        "objectives": nlp_draft["course"]["objectives"],
        "priceCents": nlp_draft["course"]["priceCents"],
        "modules": [
            {
                "id": m["id"],
                "title": m["title"],
                "lessons": [
                    {"id": x["id"], "title": x["title"], "type": x["type"], "durationMin": x["durationMin"]}
                    | ({"videoId": youtube["videoId"]} if x["id"] == first["id"] else {})
                    for x in m["lessons"]
                ],
            }
            for m in nlp_draft["modules"]
        ],
    }
    assert (
        await client.put(f"/api/v1/instructor/courses/{nlp.id}", json=nlp_body, headers=headers)
    ).status_code == 200
    assert (
        await client.post(f"/api/v1/instructor/courses/{nlp.id}/submit", headers=headers)
    ).status_code == 200
    await _as(client, "camille.laurent@example.com")
    item = (await client.get("/api/v1/admin/moderation/courses")).json()[0]
    [pending] = item["pendingYoutube"]
    assert pending["videoId"] == youtube["videoId"]
    assert "response-content-disposition=attachment" in pending["downloadUrl"]


@pytest.mark.usefixtures("seeded")
async def test_abandoned_uploads_are_purged(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    headers = await _as(client, LEARNER)
    created = await client.post(
        "/api/v1/uploads",
        json={"purpose": "avatar", "contentType": "image/png", "sizeBytes": len(PNG), "fileName": "a.png"},
        headers=headers,
    )
    upload_id = created.json()["uploadId"]
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == upload_id))
    s3.put_object(Bucket=BUCKET, Key=key, Body=PNG)  # déposé mais jamais finalisé
    await db.execute(
        update(MediaUpload)
        .where(MediaUpload.id == upload_id)
        .values(created_at=datetime.now(UTC) - timedelta(hours=25))
    )
    await db.commit()
    assert await media_service.purge_pending(db) == 1
    await db.commit()
    assert await db.scalar(select(MediaUpload).where(MediaUpload.id == upload_id)) is None
    assert s3.list_objects_v2(Bucket=BUCKET).get("KeyCount") == 0


def _keys(s3: Any) -> set[str]:
    return {o["Key"] for o in s3.list_objects_v2(Bucket=BUCKET).get("Contents", [])}


async def _key(db: AsyncSession, upload_id: str) -> str:
    key = await db.scalar(select(MediaUpload.storage_key).where(MediaUpload.id == upload_id))
    assert key is not None
    return key


@pytest.mark.usefixtures("seeded")
async def test_replaced_files_are_erased(client: httpx.AsyncClient, db: AsyncSession, s3: Any) -> None:
    # Photo remplacée, puis retirée : les deux fichiers sont notés.
    learner = await _as(client, LEARNER)
    first = await _upload(client, learner, s3, db, "avatar", "image/png", PNG)
    second = await _upload(client, learner, s3, db, "avatar", "image/png", PNG)
    await client.patch("/api/v1/me", json={"avatarUploadId": first}, headers=learner)
    await client.patch("/api/v1/me", json={"avatarUploadId": second}, headers=learner)
    await client.patch("/api/v1/me", json={"firstName": "Marie"}, headers=learner)  # sans effet
    await client.patch("/api/v1/me", json={"avatarUploadId": None}, headers=learner)

    # Couverture et ressource d'un cours, puis cours dupliqué : les fichiers partagés restent.
    headers = await _as(client, INSTRUCTOR)
    python_id = await db.scalar(select(Course.id).where(Course.slug == "python-data-science"))
    draft = (await client.get(f"/api/v1/instructor/courses/{python_id}")).json()
    cover = await _upload(client, headers, s3, db, "cover", "image/png", PNG)
    pdf = await _upload(client, headers, s3, db, "resource", "application/pdf", PDF)
    zip_ = await _upload(client, headers, s3, db, "resource", "application/zip", b"PK\x03\x04" + b"\0" * 64)
    lesson_id = draft["modules"][0]["lessons"][0]["id"]

    def body(**extra: Any) -> dict[str, Any]:
        resources = extra.pop("resources", None)
        return {
            **{
                k: draft["course"][k]
                for k in ("title", "subtitle", "description", "category", "level", "tags")
            },
            "objectives": draft["course"]["objectives"],
            "priceCents": draft["course"]["priceCents"],
            **extra,
            "modules": [
                {
                    "id": m["id"],
                    "title": m["title"],
                    "lessons": [
                        {
                            "id": x["id"],
                            "title": x["title"],
                            "type": x["type"],
                            "durationMin": x["durationMin"],
                        }
                        | ({"resources": resources} if resources is not None and x["id"] == lesson_id else {})
                        for x in m["lessons"]
                    ],
                }
                for m in draft["modules"]
            ],
        }

    url = f"/api/v1/instructor/courses/{python_id}"
    saved = await client.put(
        url,
        json=body(coverUploadId=cover, resources=[{"name": "Fiche", "kind": "pdf", "uploadId": pdf}]),
        headers=headers,
    )
    assert saved.status_code == 200, saved.text
    [resource] = saved.json()["modules"][0]["lessons"][0]["resources"]
    copy = await client.post(f"{url}/duplicate", headers=headers)
    assert copy.status_code == 201, copy.text
    # Le fichier de la ressource est remplacé, la couverture retirée.
    replaced = body(
        coverUploadId=None,
        resources=[{"id": resource["id"], "name": "Fiche", "kind": "zip", "uploadId": zip_}],
    )
    assert (await client.put(url, json=replaced, headers=headers)).status_code == 200

    before = _keys(s3)
    noted = set(await db.scalars(select(StorageGarbage.key)))
    assert noted == {
        await _key(db, first),
        await _key(db, second),
        await _key(db, cover),
        await _key(db, pdf),
    }

    # Rien n'est effacé pendant le délai de grâce ; ensuite, seuls les fichiers inutilisés.
    storage = get_storage()
    assert await collect_garbage(db, storage) == 0
    later = datetime.now(UTC) + timedelta(hours=25)
    assert await collect_garbage(db, storage, later) == 2
    await db.commit()
    gone = before - _keys(s3)
    assert gone == {await _key(db, first), await _key(db, second)}  # couverture et PDF : copiés
    assert await db.scalar(select(func.count()).select_from(StorageGarbage)) == 0
    assert await _key(db, zip_) in _keys(s3)


async def test_failed_erasure_is_retried(db: AsyncSession, s3: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    await discard(db, ["uploads/avatar/x/y/a.png", "/demo-resources/statique.pdf", None])
    await db.commit()
    assert list(await db.scalars(select(StorageGarbage.key))) == ["uploads/avatar/x/y/a.png"]
    storage = get_storage()

    async def broken(key: str) -> None:
        raise RuntimeError("stockage injoignable")

    monkeypatch.setattr(storage, "delete", broken)
    later = datetime.now(UTC) + timedelta(hours=25)
    assert await collect_garbage(db, storage, later) == 0
    assert await db.scalar(select(func.count()).select_from(StorageGarbage)) == 1
