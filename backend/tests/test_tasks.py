"""Tâches différées : elles ne partent qu'après la validation de la transaction, et jamais si la
requête échoue ; en mode inline, avant l'envoi de la réponse."""

from collections.abc import AsyncIterator, Iterator

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from sqlalchemy import event, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import DbSession
from app.core.tasks import Tasks

events: list[str] = []


async def record(name: str) -> None:
    events.append(name)


def make_app() -> FastAPI:
    app = FastAPI()

    @app.post("/ok")
    async def ok(db: DbSession, tasks: Tasks) -> dict[str, str]:
        await db.execute(text("SELECT 1"))
        tasks.enqueue(record, "tâche")
        return {"status": "ok"}

    @app.post("/echec")
    async def echec(db: DbSession, tasks: Tasks) -> None:
        await db.execute(text("SELECT 1"))
        tasks.enqueue(record, "tâche")
        raise HTTPException(status_code=409)

    return app


@pytest.fixture(params=["background", "inline"])
def mode(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    monkeypatch.setenv("LH_TASKS_MODE", request.param)
    get_settings.cache_clear()
    events.clear()

    # Trace de la validation, pour vérifier l'ordre validation → tâche.
    def committed(_: Session) -> None:
        events.append("validation")

    event.listen(Session, "after_commit", committed)
    yield request.param
    event.remove(Session, "after_commit", committed)
    get_settings.cache_clear()


@pytest.fixture
async def mini_client() -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=make_app())
    async with httpx.AsyncClient(transport=transport, base_url="https://testserver") as c:
        yield c


async def test_task_runs_after_commit(mode: str, mini_client: httpx.AsyncClient) -> None:
    response = await mini_client.post("/ok")
    assert response.status_code == 200
    assert events == ["validation", "tâche"]


async def test_task_dropped_when_request_fails(mode: str, mini_client: httpx.AsyncClient) -> None:
    response = await mini_client.post("/echec")
    assert response.status_code == 409
    assert "tâche" not in events
