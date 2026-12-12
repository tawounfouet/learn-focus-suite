"""Jalon J3, lot 4 : modération des avis (R12) et consultation du journal d'audit."""

import secrets

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.admin.models import AuditLog
from app.modules.catalog.models import Course
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
ADMIN = "camille.laurent@example.com"
LEARNER = "marie.dupont@example.com"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


@pytest.mark.usefixtures("seeded")
async def test_hide_and_show_a_review(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _as(client, LEARNER)
    assert (await client.get("/api/v1/admin/reviews")).status_code == 403

    headers = await _as(client, ADMIN)
    page = (await client.get("/api/v1/admin/reviews", params={"q": "Python pour la data"})).json()
    python_reviews = [r for r in page["items"] if r["course"]["slug"] == "python-data-science"]
    assert len(python_reviews) == 10
    target = next(r for r in python_reviews if r["rating"] == 5)

    refused = await client.patch(
        f"/api/v1/admin/reviews/{target['id']}", json={"hidden": True}, headers=headers
    )
    assert refused.status_code == 422
    hidden = await client.patch(
        f"/api/v1/admin/reviews/{target['id']}",
        json={"hidden": True, "reason": "Propos hors sujet."},
        headers=headers,
    )
    assert hidden.status_code == 200
    assert hidden.json()["hidden"] is True
    assert hidden.json()["hiddenReason"] == "Propos hors sujet."

    # Avis masqué : absent de la fiche publique, note recalculée sur 9 avis (huit 5 moins un, deux 4).
    public = (await client.get("/api/v1/courses/python-data-science/reviews")).json()
    assert public["reviewCount"] == 9
    assert public["rating"] == 4.8  # (7 x 5 + 2 x 4) / 9 = 4,78 → 4,8
    assert target["id"] not in {r["id"] for r in public["items"]}
    rating = await db.scalar(select(Course.review_count).where(Course.slug == "python-data-science"))
    assert rating == 9

    hidden_list = (await client.get("/api/v1/admin/reviews", params={"state": "hidden"})).json()["items"]
    assert [r["id"] for r in hidden_list] == [target["id"]]
    visible = (await client.get("/api/v1/admin/reviews", params={"state": "visible"})).json()["items"]
    assert target["id"] not in {r["id"] for r in visible}

    shown = await client.patch(
        f"/api/v1/admin/reviews/{target['id']}", json={"hidden": False}, headers=headers
    )
    assert shown.json()["hidden"] is False
    assert shown.json()["hiddenReason"] is None
    assert (await client.get("/api/v1/courses/python-data-science/reviews")).json()["reviewCount"] == 10

    actions = list(await db.scalars(select(AuditLog.action).order_by(AuditLog.created_at)))
    assert actions == ["review.hide", "review.show"]
    unknown = "00000000-0000-7000-8000-000000000000"
    response = await client.patch(f"/api/v1/admin/reviews/{unknown}", json={"hidden": False}, headers=headers)
    assert response.status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_reviews_pagination(client: httpx.AsyncClient) -> None:
    await _as(client, ADMIN)
    first = (await client.get("/api/v1/admin/reviews")).json()
    assert len(first["items"]) == 50
    second = (await client.get("/api/v1/admin/reviews", params={"cursor": first["nextCursor"]})).json()
    ids = [r["id"] for r in first["items"] + second["items"]]
    assert len(ids) == len(set(ids)) == 80  # 10 avis x 8 cours publiés
    assert second["nextCursor"] is None


@pytest.mark.usefixtures("seeded")
async def test_audit_log_lists_admin_actions(client: httpx.AsyncClient) -> None:
    headers = await _as(client, ADMIN)
    nlp = (await client.get("/api/v1/admin/moderation/courses")).json()[0]["course"]
    nlp_id = nlp["id"]
    await client.post(
        f"/api/v1/admin/courses/{nlp_id}/moderation",
        json={"decision": "reject", "note": "Ajoutez des exercices."},
        headers=headers,
    )
    marie = (await client.get("/api/v1/admin/users", params={"q": LEARNER})).json()["items"][0]["user"]["id"]
    await client.patch(f"/api/v1/admin/users/{marie}", json={"role": "instructor"}, headers=headers)

    log = (await client.get("/api/v1/admin/audit-log")).json()
    assert [e["action"] for e in log["items"]] == ["user.role", "course.reject"]
    role, reject = log["items"]
    assert role["actor"]["firstName"] == "Camille"
    assert role["targetLabel"] == f"Marie Dupont ({LEARNER})"
    assert role["details"] == {"before": "learner", "after": "instructor"}
    assert (
        reject["targetLabel"] == "NLP avancé : du texte aux transformers" or reject["targetType"] == "course"
    )
    assert reject["details"]["note"] == "Ajoutez des exercices."

    courses_only = (await client.get("/api/v1/admin/audit-log", params={"action": "course."})).json()
    assert [e["action"] for e in courses_only["items"]] == ["course.reject"]
    users_only = (await client.get("/api/v1/admin/audit-log", params={"targetType": "user"})).json()
    assert [e["action"] for e in users_only["items"]] == ["user.role"]

    await _as(client, LEARNER)
    assert (await client.get("/api/v1/admin/audit-log")).status_code == 403
