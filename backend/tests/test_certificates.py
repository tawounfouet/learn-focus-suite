"""Jalon J2, lot 4 : certificats (R6) — émission unique, numéro de séquence, consultation,
vérification publique et PDF."""

import asyncio
import re
import secrets
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course, Lesson, Module
from app.modules.identity.models import User
from app.modules.learning.certificates import certificate_code
from app.modules.learning.models import Certificate
from app.scripts.seed import seed_database
from tests.helpers import csrf, login, register

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
LEARNER = "marie.dupont@example.com"
ADMIN = "camille.laurent@example.com"
COURSE = "cybersecurite-intro"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _lessons(db: AsyncSession, slug: str = COURSE) -> list[Lesson]:
    course_id = await db.scalar(select(Course.id).where(Course.slug == slug))
    return list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )


async def _finish(
    client: httpx.AsyncClient, headers: dict[str, str], lessons: list[Lesson], slug: str = COURSE
) -> dict[str, Any]:
    course_id = (await client.get(f"/api/v1/courses/{slug}")).json()["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    result: dict[str, Any] = {}
    for lesson in lessons:
        response = await client.put(
            f"/api/v1/me/courses/{slug}/lessons/{lesson.id}/completion",
            json={"completed": True},
            headers=headers,
        )
        assert response.status_code == 200, response.text
        result = response.json()
    return result


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


def test_certificate_code_format() -> None:
    assert certificate_code(7, datetime(2026, 12, 11, tzinfo=UTC), "7KQ3XM") == "LH-2026-00007-7KQ3XM"
    assert certificate_code(123456, datetime(2027, 1, 1, tzinfo=UTC), "ABCDEF") == "LH-2027-123456-ABCDEF"
    # Suffixe aléatoire : six caractères sans ambiguïté (ni 0/O, ni 1/I/L), différent à chaque émission.
    codes = {certificate_code(7, datetime(2026, 12, 11, tzinfo=UTC)) for _ in range(50)}
    assert len(codes) == 50
    assert all(re.fullmatch(r"LH-2026-00007-[2-9A-HJKMNP-Z]{6}", code) for code in codes)


@pytest.mark.usefixtures("seeded")
async def test_certificate_issued_once_when_the_course_is_completed(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db)
    headers = await _as(client, LEARNER)
    result = await _finish(client, headers, lessons)
    assert result["courseCompleted"] is True
    certificate_id = result["certificateId"]
    assert certificate_id

    # Décocher puis recocher : le cours est de nouveau terminé, avec le même certificat (R6).
    url = f"/api/v1/me/courses/{COURSE}/lessons/{lessons[0].id}/completion"
    await client.put(url, json={"completed": False}, headers=headers)
    assert len((await client.get("/api/v1/me/certificates")).json()) == 1  # conservé
    again = (await client.put(url, json={"completed": True}, headers=headers)).json()
    assert again["courseCompleted"] is True
    assert again["certificateId"] == certificate_id
    assert await db.scalar(select(func.count()).select_from(Certificate)) == 1

    mine = (await client.get("/api/v1/me/certificates")).json()
    assert len(mine) == 1
    assert mine[0]["id"] == certificate_id
    assert re.fullmatch(r"LH-\d{4}-\d{5,}-[2-9A-HJKMNP-Z]{6}", mine[0]["code"])
    assert mine[0]["course"]["title"] == "Introduction à la cybersécurité"
    assert mine[0]["revoked"] is False
    assert mine[0]["durationMin"] == sum(lesson.duration_min for lesson in lessons)
    assert mine[0]["instructor"]["firstName"]


@pytest.mark.usefixtures("seeded")
async def test_numbers_come_from_a_sequence(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, LEARNER)
    first = await _finish(client, headers, await _lessons(db, COURSE))
    second = await _finish(client, headers, await _lessons(db, "ux-ui-moderne"), slug="ux-ui-moderne")
    numbers = sorted(
        await db.scalars(
            select(Certificate.number).where(
                Certificate.id.in_([first["certificateId"], second["certificateId"]])
            )
        )
    )
    assert numbers[1] == numbers[0] + 1
    codes = await db.scalars(select(Certificate.code))
    assert len(set(codes)) == 2


@pytest.mark.usefixtures("seeded")
async def test_simultaneous_completions_issue_a_single_certificate(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    lessons = await _lessons(db)
    headers = await _as(client, LEARNER)
    await _finish(client, headers, lessons[:-2])
    results = await asyncio.gather(
        *(
            client.put(
                f"/api/v1/me/courses/{COURSE}/lessons/{lesson.id}/completion",
                json={"completed": True},
                headers=headers,
            )
            for lesson in lessons[-2:]
        )
    )
    issued = [r.json()["certificateId"] for r in results if r.json()["certificateId"]]
    assert len(issued) == 1
    assert await db.scalar(select(func.count()).select_from(Certificate)) == 1


@pytest.mark.usefixtures("seeded")
async def test_certificate_detail_is_private_to_its_holder_and_admins(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    headers = await _as(client, LEARNER)
    certificate_id = (await _finish(client, headers, await _lessons(db)))["certificateId"]
    detail = (await client.get(f"/api/v1/certificates/{certificate_id}")).json()
    assert detail["holder"]["lastName"] == "Dupont"
    assert detail["verifyUrl"].endswith(f"/verify/{detail['code']}")
    await client.post("/api/v1/auth/logout", headers=headers)

    other = await register(client, email="curieux@example.com")
    assert (await client.get(f"/api/v1/certificates/{certificate_id}")).status_code == 404
    assert (await client.get(f"/api/v1/certificates/{certificate_id}/pdf")).status_code == 404
    await client.post("/api/v1/auth/logout", headers=csrf(other))

    await _as(client, ADMIN)
    assert (await client.get(f"/api/v1/certificates/{certificate_id}")).status_code == 200


@pytest.mark.usefixtures("seeded")
async def test_public_verification_reveals_only_the_name_and_the_course(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    headers = await _as(client, LEARNER)
    certificate_id = (await _finish(client, headers, await _lessons(db)))["certificateId"]
    code = (await client.get(f"/api/v1/certificates/{certificate_id}")).json()["code"]
    await client.post("/api/v1/auth/logout", headers=headers)

    response = await client.get(f"/api/v1/certificates/verify/{code.lower()}")
    assert response.status_code == 200
    assert response.json() == {
        "valid": True,
        "revoked": False,
        "holderName": "Marie Dupont",
        "courseTitle": "Introduction à la cybersécurité",
        "issuedAt": response.json()["issuedAt"],
    }
    assert (await client.get("/api/v1/certificates/verify/LH-2026-99999")).status_code == 404
    # Le numéro de séquence seul ne suffit pas : sans le suffixe aléatoire, le code est inconnu.
    without_suffix = code.rsplit("-", 1)[0]
    assert (await client.get(f"/api/v1/certificates/verify/{without_suffix}")).status_code == 404

    # Révoqué (remboursement, jalon J4) : toujours vérifiable, mais invalide.
    certificate = await db.get(Certificate, certificate_id)
    assert certificate is not None
    certificate.revoked_at = datetime.now(UTC)
    await db.commit()
    assert (await client.get(f"/api/v1/certificates/verify/{code}")).json()["valid"] is False


@pytest.mark.usefixtures("seeded")
async def test_public_verification_is_rate_limited(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("LH_RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    try:
        codes = [
            (await client.get(f"/api/v1/certificates/verify/LH-2026-{n:05d}")).status_code for n in range(31)
        ]
    finally:
        get_settings.cache_clear()
    assert codes[:30] == [404] * 30
    assert codes[30] == 429


@pytest.mark.usefixtures("seeded")
async def test_certificate_pdf(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, LEARNER)
    certificate_id = (await _finish(client, headers, await _lessons(db)))["certificateId"]
    response = await client.get(f"/api/v1/certificates/{certificate_id}/pdf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-")
    code = (await client.get(f"/api/v1/certificates/{certificate_id}")).json()["code"]
    assert f'filename="certificat-{code}.pdf"' in response.headers["content-disposition"]


@pytest.mark.usefixtures("seeded")
async def test_export_lists_certificates(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, LEARNER)
    await _finish(client, headers, await _lessons(db))
    export = (await client.get("/api/v1/me/export")).json()
    assert [c["courseTitle"] for c in export["certificates"]] == ["Introduction à la cybersécurité"]
    user = await db.scalar(select(User).where(User.email == LEARNER))
    assert user is not None
