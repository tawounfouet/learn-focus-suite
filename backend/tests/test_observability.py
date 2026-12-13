"""Supervision : identifiant de requête, journal d'accès, journaux JSON, Sentry, disponibilité."""

import json
import logging
import time
from datetime import timedelta
from pathlib import Path

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.observability import JsonFormatter, _scrub_event, request_id_var
from app.modules.identity.service import utcnow
from app.modules.notifications.models import EmailOutbox


async def test_request_id_is_returned_and_reused_from_the_proxy(client: httpx.AsyncClient) -> None:
    generated = (await client.get("/api/v1/health")).headers["X-Request-ID"]
    assert len(generated) == 32
    forwarded = await client.get("/api/v1/health", headers={"X-Request-ID": "caddy-0123456789"})
    assert forwarded.headers["X-Request-ID"] == "caddy-0123456789"
    # Valeur douteuse (trop courte, caractères interdits) : remplacée.
    odd = await client.get("/api/v1/health", headers={"X-Request-ID": "<script>"})
    assert odd.headers["X-Request-ID"] != "<script>"


async def test_access_log_uses_route_templates(
    client: httpx.AsyncClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO, logger="learnhub.access"):
        response = await client.get("/api/v1/courses/un-cours-inconnu?q=secret")
    assert response.status_code == 404
    [record] = [r for r in caplog.records if r.name == "learnhub.access"]
    assert record.path == "/api/v1/courses/{id_or_slug}"  # type: ignore[attr-defined]
    assert record.status == 404  # type: ignore[attr-defined]
    assert "un-cours-inconnu" not in record.getMessage()
    assert "secret" not in record.getMessage()

    # Une ligne JSON par événement, avec l'identifiant de la requête.
    token = request_id_var.set("req-0123456789")
    try:
        line = json.loads(JsonFormatter("api").format(record))
    finally:
        request_id_var.reset(token)
    assert line["component"] == "api"
    assert line["request_id"] == "req-0123456789"
    assert line["path"] == "/api/v1/courses/{id_or_slug}"
    assert line["status"] == 404
    assert isinstance(line["duration_ms"], float)


def test_json_logs_by_default_in_exposed_environments() -> None:
    assert not Settings(environment="development").log_json
    assert Settings(environment="staging").log_json
    assert Settings(environment="production").log_json
    assert Settings(environment="development", log_format="json").log_json
    assert not Settings(environment="production", log_format="text").log_json


def test_sentry_events_are_scrubbed() -> None:
    event = {
        "request": {
            "url": "https://learnhub.example/api/v1/auth/login",
            "cookies": {"lh_session": "secret"},
            "data": {"password": "secret"},
            "query_string": "token=secret",
            "headers": {"Cookie": "lh_session=secret", "X-CSRF-Token": "secret", "User-Agent": "Firefox"},
        }
    }
    token = request_id_var.set("req-0123456789")
    try:
        scrubbed = _scrub_event(event, None)
    finally:
        request_id_var.reset(token)
    assert "secret" not in json.dumps(scrubbed)
    assert scrubbed["request"]["headers"] == {"User-Agent": "Firefox"}
    assert scrubbed["tags"]["request_id"] == "req-0123456789"


async def _mark_worker_alive(db: AsyncSession, seconds_ago: int = 60) -> None:
    await db.execute(
        text(
            "INSERT INTO procrastinate_periodic_defers (task_name, defer_timestamp, periodic_id) "
            "VALUES ('publish_scheduled', :ts, '')"
        ),
        {"ts": int(time.time()) - seconds_ago},
    )
    await db.commit()


async def test_readiness_reports_worker_and_mail(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # Aucun passage du worker : en retard.
    response = await client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json() == {
        "status": "degraded",
        "checks": {"database": "ok", "worker": "late", "mail": "ok"},
    }

    await _mark_worker_alive(db)
    response = await client.get("/api/v1/health/ready")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

    # Un e-mail prêt depuis 20 minutes et toujours pas parti : file bloquée.
    now = utcnow()
    db.add(
        EmailOutbox(
            event_type="verify",
            recipient_hash="0" * 64,
            idempotency_key="sante-1",
            next_attempt_at=now - timedelta(minutes=20),
            expires_at=now + timedelta(days=1),
        )
    )
    await db.commit()
    response = await client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json()["checks"] == {"database": "ok", "worker": "ok", "mail": "late"}


async def test_worker_late_after_three_missed_runs(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _mark_worker_alive(db, seconds_ago=20 * 60)
    assert (await client.get("/api/v1/health/ready")).json()["checks"]["worker"] == "late"


async def test_telemetry_exposes_only_the_frontend_dsn(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert (await client.get("/api/v1/telemetry")).json() == {
        "sentryDsn": None,
        "environment": "test",
        "release": None,
    }
    monkeypatch.setenv("LH_SENTRY_DSN", "https://cle-serveur@o1.ingest.sentry.io/1")
    monkeypatch.setenv("LH_SENTRY_FRONTEND_DSN", "https://cle-front@o1.ingest.sentry.io/2")
    monkeypatch.setenv("LH_RELEASE", "abc123")
    get_settings.cache_clear()
    try:
        body = (await client.get("/api/v1/telemetry")).json()
    finally:
        get_settings.cache_clear()
    assert body == {
        "sentryDsn": "https://cle-front@o1.ingest.sentry.io/2",
        "environment": "test",
        "release": "abc123",
    }


def test_release_comes_from_the_release_file(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    from app.core import config

    release_file = tmp_path / "RELEASE"
    release_file.write_text("0b85e1c\n", encoding="utf-8")
    monkeypatch.setattr(config, "RELEASE_FILE", release_file)
    monkeypatch.delenv("LH_RELEASE", raising=False)
    assert Settings().release == "0b85e1c"
    monkeypatch.setenv("LH_RELEASE", "abc123")
    assert Settings().release == "abc123"
    release_file.unlink()
    monkeypatch.delenv("LH_RELEASE")
    assert Settings().release is None
