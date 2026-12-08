"""Aides communes aux tests de l'API."""

import re
import secrets
from typing import Any

import httpx

from app.core.mail import MemoryMailer

# Généré à chaque session de tests : aucun mot de passe en clair dans le dépôt.
PASSWORD = "Pw-" + secrets.token_urlsafe(16)


def register_body(**overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "firstName": "Marie",
        "lastName": "Dupont",
        "email": "marie.dupont@example.com",
        "password": PASSWORD,
        "timezone": "Europe/Paris",
    }
    body.update(overrides)
    return body


async def register(client: httpx.AsyncClient, **overrides: Any) -> dict[str, Any]:
    response = await client.post("/api/v1/auth/register", json=register_body(**overrides))
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


async def login(
    client: httpx.AsyncClient, email: str = "marie.dupont@example.com", password: str = PASSWORD, **extra: Any
) -> httpx.Response:
    return await client.post("/api/v1/auth/login", json={"email": email, "password": password, **extra})


def last_token(mailer: MemoryMailer) -> str:
    match = re.search(r"token=([\w-]+)", mailer.outbox[-1].text)
    assert match, mailer.outbox[-1].text
    return match.group(1)


def csrf(me: dict[str, Any]) -> dict[str, str]:
    return {"X-CSRF-Token": me["csrfToken"]}
