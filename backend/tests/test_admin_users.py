"""Jalon J3, lot 3 : gestion des comptes par les admins (invitation, rôle, suspension, dernier admin)."""

import secrets
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.mail import MemoryMailer
from app.modules.admin.models import AuditLog
from app.modules.identity.models import User
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
ADMIN = "camille.laurent@example.com"
LEARNER = "marie.dupont@example.com"
INSTRUCTOR = "jean.martin@example.com"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str, password: str = SEED_PASSWORD) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, password)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _user_id(client: httpx.AsyncClient, email: str) -> str:
    page = (await client.get("/api/v1/admin/users", params={"q": email})).json()
    [row] = page["items"]
    user_id: str = row["user"]["id"]
    return user_id


@pytest.mark.usefixtures("seeded")
async def test_list_filters_and_pagination(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await _as(client, LEARNER)
    assert (await client.get("/api/v1/admin/users")).status_code == 403

    # 19 comptes de démonstration : de quoi dépasser une page de 50.
    for index in range(40):
        db.add(User(email=f"extra{index:02d}@example.com", first_name="Extra", last_name=f"N{index:02d}"))
    await db.commit()
    await _as(client, ADMIN)
    first = (await client.get("/api/v1/admin/users")).json()
    assert len(first["items"]) == 50
    assert first["nextCursor"] is not None
    second = (await client.get("/api/v1/admin/users", params={"cursor": first["nextCursor"]})).json()
    ids = [r["user"]["id"] for r in first["items"] + second["items"]]
    assert len(ids) == len(set(ids)) == 59
    assert second["nextCursor"] is None

    jean = (await client.get("/api/v1/admin/users", params={"q": "jean martin"})).json()["items"]
    assert [r["user"]["email"] for r in jean] == [INSTRUCTOR]
    assert jean[0]["coursesOwned"] == 4
    assert "lastActiveAt" in jean[0]
    marie = (await client.get("/api/v1/admin/users", params={"q": "MARIE.DUPONT"})).json()["items"]
    assert marie[0]["enrollments"] == 0
    admins = (await client.get("/api/v1/admin/users", params={"role": "admin"})).json()["items"]
    assert {r["user"]["email"] for r in admins} == {ADMIN}
    assert (await client.get("/api/v1/admin/users", params={"status": "suspended"})).json()["items"] == []


@pytest.mark.usefixtures("seeded")
async def test_invited_user_chooses_a_password(
    client: httpx.AsyncClient, db: AsyncSession, mailer: MemoryMailer
) -> None:
    headers = await _as(client, ADMIN)
    body = {
        "firstName": "Lina",
        "lastName": "Haddad",
        "email": "Lina.Haddad@example.com",
        "role": "instructor",
    }
    response = await client.post("/api/v1/admin/users", json=body, headers=headers)
    assert response.status_code == 201, response.text
    created = response.json()
    assert created["user"]["email"] == "lina.haddad@example.com"
    assert created["user"]["role"] == "instructor"
    assert created["user"]["emailVerified"] is False
    again = await client.post("/api/v1/admin/users", json=body, headers=headers)
    assert again.json()["code"] == "conflict"

    [mail] = mailer.outbox
    assert mail.to == "lina.haddad@example.com"
    assert mail.subject == "Votre compte LearnHub est prêt"
    assert "Camille Laurent" in mail.text
    link = next(line for line in mail.text.splitlines() if "/reset-password?token=" in line)
    token = parse_qs(urlparse(link).query)["token"][0]

    # Pas de connexion possible avant d'avoir choisi un mot de passe.
    client.cookies.clear()
    assert (await login(client, "lina.haddad@example.com", "n'importe-quoi")).status_code == 401
    password = "Pw-" + secrets.token_urlsafe(16)
    reset = await client.post("/api/v1/auth/password/reset", json={"token": token, "password": password})
    assert reset.status_code in (200, 204), reset.text
    await _as(client, "lina.haddad@example.com", password)
    me = (await client.get("/api/v1/me")).json()
    assert me["emailVerified"] is True
    assert me["role"] == "instructor"

    log = await db.scalar(select(AuditLog).where(AuditLog.action == "user.create"))
    assert log is not None
    assert log.details == {"role": "instructor"}


@pytest.mark.usefixtures("seeded")
async def test_role_change_and_suspension_revoke_sessions(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    # Marie est connectée dans un autre navigateur.
    other = httpx.AsyncClient(transport=client._transport, base_url=str(client.base_url))
    assert (await login(other, LEARNER, SEED_PASSWORD)).status_code == 200
    assert (await other.get("/api/v1/me")).status_code == 200

    headers = await _as(client, ADMIN)
    marie = await _user_id(client, LEARNER)
    response = await client.patch(
        f"/api/v1/admin/users/{marie}", json={"role": "instructor"}, headers=headers
    )
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "instructor"
    assert (await other.get("/api/v1/me")).status_code == 401  # session révoquée

    assert (await login(other, LEARNER, SEED_PASSWORD)).status_code == 200
    response = await client.patch(
        f"/api/v1/admin/users/{marie}", json={"status": "suspended"}, headers=headers
    )
    assert response.json()["user"]["status"] == "suspended"
    assert (await other.get("/api/v1/me")).status_code == 401
    refused = await login(other, LEARNER, SEED_PASSWORD)
    assert refused.json()["code"] == "account_suspended"

    response = await client.patch(f"/api/v1/admin/users/{marie}", json={"status": "active"}, headers=headers)
    assert response.json()["user"]["status"] == "active"
    assert (await login(other, LEARNER, SEED_PASSWORD)).status_code == 200
    await other.aclose()

    actions = list(await db.scalars(select(AuditLog.action).order_by(AuditLog.created_at)))
    assert actions == ["user.role", "user.suspend", "user.reactivate"]
    role_log = await db.scalar(select(AuditLog).where(AuditLog.action == "user.role"))
    assert role_log is not None
    assert role_log.details == {"before": "learner", "after": "instructor"}


@pytest.mark.usefixtures("seeded")
async def test_last_admin_and_self_protection(client: httpx.AsyncClient) -> None:
    headers = await _as(client, ADMIN)
    me = await _user_id(client, ADMIN)
    for change in ({"role": "learner"}, {"status": "suspended"}):
        response = await client.patch(f"/api/v1/admin/users/{me}", json=change, headers=headers)
        assert response.status_code == 409
        assert response.json()["code"] == "last_admin"

    # Un second admin ne peut pas rétrograder le seul autre admin s'il ne reste que lui… mais l'inverse oui.
    jean = await _user_id(client, INSTRUCTOR)
    response = await client.patch(f"/api/v1/admin/users/{jean}", json={"role": "admin"}, headers=headers)
    assert response.status_code == 200
    jean_headers = await _as(client, INSTRUCTOR)
    camille = await _user_id(client, ADMIN)
    response = await client.patch(
        f"/api/v1/admin/users/{camille}", json={"role": "learner"}, headers=jean_headers
    )
    assert response.status_code == 200
    # Jean est désormais le dernier admin actif : personne ne peut le rétrograder ni le suspendre.
    response = await client.patch(
        f"/api/v1/admin/users/{jean}", json={"status": "suspended"}, headers=jean_headers
    )
    assert response.json()["code"] == "last_admin"

    unknown = "00000000-0000-7000-8000-000000000000"
    assert (
        await client.patch(f"/api/v1/admin/users/{unknown}", json={}, headers=jean_headers)
    ).status_code == 404
