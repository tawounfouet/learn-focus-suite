"""Back-office technique (docs/BACKOFFICE.md, section 11 : critères d'acceptation)."""

import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.backoffice.views import ALL_VIEWS
from app.backoffice.views.base import ReadOnlyView
from app.core.rate_limit_models import RateLimitBucket
from app.main import create_app
from app.modules.admin.models import AuditLog
from app.modules.identity.models import EmailToken, EmailTokenPurpose, User, UserSession, UserStatus
from app.modules.learning.models import Enrollment
from app.modules.notifications.models import EmailOutbox
from app.scripts.seed import seed_database
from tests.helpers import login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
ADMIN = "camille.laurent@example.com"
INSTRUCTOR = "jean.martin@example.com"
LEARNER = "marie.dupont@example.com"
BASE = "/api/internal/db"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> None:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text


@pytest.mark.usefixtures("seeded")
async def test_access_by_session_and_role(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # 1. Sans session : vers la connexion du front, qui ramène ici.
    anonymous = await client.get(f"{BASE}/")
    assert anonymous.status_code == 302
    assert anonymous.headers["location"].endswith("/login?next=%2Fapi%2Finternal%2Fdb%2F")
    assert (await client.get(f"{BASE}/login")).status_code == 302

    for email in (LEARNER, INSTRUCTOR):
        await _as(client, email)
        assert (await client.get(f"{BASE}/")).status_code == 403
        assert (await client.get(f"{BASE}/user/list")).status_code == 403

    await _as(client, ADMIN)
    page = await client.get(f"{BASE}/")
    assert page.status_code == 200
    # En-têtes de protection.
    assert page.headers["cache-control"] == "no-store"
    assert page.headers["x-robots-tag"] == "noindex, nofollow"
    assert page.headers["referrer-policy"] == "no-referrer"
    assert "frame-ancestors 'none'" in page.headers["content-security-policy"]
    # Fichiers servis par l'application, pas de CDN.
    assert "https://cdn" not in page.text

    # 2. Session révoquée ou compte bloqué : refus à la requête suivante.
    admin_id = await db.scalar(select(User.id).where(User.email == ADMIN))
    await db.execute(update(UserSession).where(UserSession.user_id == admin_id).values(revoked_at=func.now()))
    await db.commit()
    assert (await client.get(f"{BASE}/user/list")).status_code == 302
    await _as(client, ADMIN)
    await db.execute(update(User).where(User.id == admin_id).values(status=UserStatus.SUSPENDED))
    await db.commit()
    assert (await client.get(f"{BASE}/user/list")).status_code == 302


@pytest.mark.usefixtures("seeded")
async def test_every_view_lists_and_details_without_secrets(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    # Des lignes dans les tables à secrets, pour vérifier qu'ils ne s'affichent pas.
    user_id = await db.scalar(select(User.id).where(User.email == LEARNER))
    now = datetime.now(UTC)
    await db.execute(
        insert(EmailToken).values(
            id=uuid.uuid4(),
            user_id=user_id,
            purpose=EmailTokenPurpose.RESET,
            token_hash=b"\xde\xad\xbe\xef" * 8,
            expires_at=now + timedelta(hours=1),
        )
    )
    await db.execute(
        insert(EmailOutbox).values(
            id=uuid.uuid4(),
            event_type="welcome",
            recipient_hash="recipient-hash-secret-value",
            encrypted_payload=b"encrypted-payload-secret",
            idempotency_key=f"welcome:{user_id}",
            status="pending",
            attempts=0,
            next_attempt_at=now,
            expires_at=now + timedelta(days=1),
        )
    )
    await db.execute(
        insert(RateLimitBucket).values(
            key_hash="f" * 64, hits=3, expires_at=now + timedelta(minutes=1), updated_at=now
        )
    )
    await db.commit()
    secrets_in_db = [
        *(await db.scalars(select(User.password_hash).where(User.password_hash.is_not(None)))),
        *[h.hex() for h in await db.scalars(select(UserSession.token_hash))],
        "deadbeef",
        "recipient-hash-secret-value",
        "encrypted-payload-secret",
        "f" * 64,
    ]

    await _as(client, ADMIN)
    opened: list[str] = []
    secret_names = {"password_hash", "token_hash", "encrypted_payload", "recipient_hash", "key_hash"}
    for view in ALL_VIEWS:
        assert issubclass(view, ReadOnlyView)
        flags = (view.can_create, view.can_edit, view.can_delete, view.can_export, view.can_import)
        assert not any(flags)
        listing = await client.get(f"{BASE}/{view.identity}/list")
        assert listing.status_code == 200, (view.identity, listing.text[:500])
        pages = [listing.text]
        detail_links = re.findall(rf'href="[^"]*/{view.identity}/details/([^"]+)"', listing.text)
        if view.filtered_only:
            assert "ouvrez-la depuis une fiche" in listing.text
        if detail_links:
            detail = await client.get(f"{BASE}/{view.identity}/details/{detail_links[0]}")
            assert detail.status_code == 200, (view.identity, detail.text[:500])
            pages.append(detail.text)
            opened.append(view.identity)
        for html in pages:
            for secret in secrets_in_db:
                assert secret not in html, (view.identity, "secret affiché")
            for name in secret_names:
                assert f">{name}<" not in html, (view.identity, name)

    # Les tables remplies par la démonstration ont toutes ouvert une fiche.
    assert {"user", "user-session", "email-token", "course", "lesson", "payment", "email-outbox"} <= set(
        opened
    )

    for page in ("jobs", "rate-limits"):
        response = await client.get(f"{BASE}/{page}")
        assert response.status_code == 200, (page, response.text[:3000])
        assert "f" * 64 not in response.text
    assert "ffffffff…" in (await client.get(f"{BASE}/rate-limits")).text

    # Liste filtrée depuis une fiche : progression d'une inscription.
    enrollment = await db.scalar(select(Enrollment.id).limit(1))
    filtered = await client.get(f"{BASE}/lesson-progress/list", params={"enrollment_id": str(enrollment)})
    assert filtered.status_code == 200, re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", filtered.text))[-600:]
    assert "ouvrez-la depuis une fiche" not in filtered.text
    progress = re.findall(r'href="[^"]*/lesson-progress/details/([^"]+)"', filtered.text)
    if progress:
        # Clé composée (inscription ; leçon).
        assert (await client.get(f"{BASE}/lesson-progress/details/{progress[0]}")).status_code == 200

    # Recherche par e-mail sur une table liée (jointure sur users).
    sessions = await client.get(f"{BASE}/user-session/list", params={"search": "camille"})
    assert sessions.status_code == 200


@pytest.mark.usefixtures("seeded")
async def test_read_only_and_details_audited(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _as(client, ADMIN)
    learner = await db.scalar(select(User.id).where(User.email == LEARNER))
    before = await db.scalar(select(func.count()).select_from(User))

    # 6 et 8. Écritures refusées, avant même l'authentification ; rien ne change en base.
    for method, path in (
        ("POST", f"{BASE}/user/create"),
        ("POST", f"{BASE}/user/edit/{learner}"),
        ("DELETE", f"{BASE}/user/delete?pks={learner}"),
        ("POST", f"{BASE}/user/import"),
        ("PUT", f"{BASE}/user/list"),
        ("PATCH", "/api/internal/anything"),
    ):
        response = await client.request(method, path, data={"email": "pirate@example.com"})
        assert response.status_code == 405, (method, path)
        assert response.headers["allow"] == "GET, HEAD"
    for path in (f"{BASE}/user/create", f"{BASE}/user/edit/{learner}", f"{BASE}/user/export/csv"):
        assert (await client.get(path)).status_code == 403, path
    assert await db.scalar(select(func.count()).select_from(User)) == before

    # 7. Ouvrir une fiche à données personnelles est journalisé ; une liste, non.
    await client.get(f"{BASE}/user/list")
    assert await db.scalar(select(func.count()).select_from(AuditLog)) == 0
    detail = await client.get(f"{BASE}/user/details/{learner}")
    assert detail.status_code == 200
    assert "Ouvrir dans le Studio" in detail.text
    assert "Inscriptions" in detail.text
    entry = await db.scalar(select(AuditLog))
    assert entry is not None
    assert (entry.action, entry.target_type, entry.target_id) == ("backoffice.view", "user", learner)
    # Une fiche sans donnée personnelle (cours) n'est pas journalisée.
    course = await client.get(f"{BASE}/course/list")
    first = re.findall(r'href="[^"]*/course/details/([^"]+)"', course.text)[0]
    await client.get(f"{BASE}/course/details/{first}")
    assert await db.scalar(select(func.count()).select_from(AuditLog)) == 1


async def test_disabled_backoffice_answers_404(monkeypatch: pytest.MonkeyPatch) -> None:
    # 3. Désactivé : 404 partout (aucune route montée).
    from app.core import config

    monkeypatch.setenv("LH_BACKOFFICE_ENABLED", "false")
    config.get_settings.cache_clear()
    try:
        app = create_app()
    finally:
        monkeypatch.delenv("LH_BACKOFFICE_ENABLED")
        config.get_settings.cache_clear()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="https://testserver") as c:
        assert (await c.get(f"{BASE}/")).status_code == 404
        assert (await c.get(f"{BASE}/user/list")).status_code == 404
        assert (await c.post(f"{BASE}/user/create")).status_code == 404


def test_activation_by_environment() -> None:
    from app.core.config import Settings

    assert Settings(environment="development").backoffice_active
    assert not Settings(environment="production").backoffice_active
    assert Settings(environment="staging", backoffice_enabled=True).backoffice_active
    # Jamais dans les aperçus, même demandé.
    assert not Settings(environment="preview", backoffice_enabled=True).backoffice_active
    # Valeur vide (fichier .env) : comme absente.
    assert Settings.model_validate({"environment": "test", "backoffice_enabled": ""}).backoffice_active


@pytest.mark.usefixtures("seeded")
async def test_rate_limit_counts_pages_not_static_files(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    import app.backoffice as backoffice
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "rate_limit_enabled", True)
    monkeypatch.setattr(backoffice, "RATE_LIMIT", 3)
    await _as(client, ADMIN)
    page = await client.get(f"{BASE}/user/list")
    assert page.status_code == 200
    statics = re.findall(r'(?:href|src)="[^"]*(/api/internal/db/statics/[^"?]+)', page.text)
    assert len(statics) > 3
    # Les fichiers statiques d'une page ne consomment pas la limite.
    for path in statics:
        assert (await client.get(path)).status_code == 200, path
    assert (await client.get(f"{BASE}/course/list")).status_code == 200
    assert (await client.get(f"{BASE}/lesson/list")).status_code == 200
    limited = await client.get(f"{BASE}/comment/list")
    assert limited.status_code == 429
    assert "pages du back-office" in limited.json()["detail"]
