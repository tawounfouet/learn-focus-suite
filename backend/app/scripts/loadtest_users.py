"""Comptes apprenants du test de charge k6 (docs/operations/LOAD_TEST.md), e-mail déjà vérifié.

    LH_LOADTEST_PASSWORD=… python -m app.scripts.loadtest_users 20

Crée (ou laisse tels quels) `k6-0@example.com` à `k6-<n-1>@example.com`, avec le mot de passe donné.
Réservé aux bases jetables : refusé en aperçu, en recette, en répétition et en production.
"""

import asyncio
import os
import sys

from app.core.config import get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.security import hash_password, password_problem
from app.modules.identity.models import UserRole
from app.scripts.seed import _ensure_user


def loadtest_email(index: int) -> str:
    return f"k6-{index}@example.com"


async def create_users(count: int, password: str) -> int:
    password_hash = hash_password(password)
    created = 0
    async with get_sessionmaker()() as db, db.begin():
        for index in range(count):
            _, is_new = await _ensure_user(
                db,
                first_name="Charge",
                last_name=f"Apprenant {index}",
                email=loadtest_email(index),
                role=UserRole.LEARNER,
                password_hash=password_hash,
            )
            created += is_new
    await dispose_engine()
    return created


def main() -> None:
    settings = get_settings()
    if settings.is_production_like:
        raise SystemExit("Refusé : comptes de test de charge seulement sur une base jetable.")
    password = os.environ.get("LH_LOADTEST_PASSWORD", "")
    problem = password_problem(password)
    if problem:
        raise SystemExit(f"LH_LOADTEST_PASSWORD : {problem}")
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    created = asyncio.run(create_users(count, password))
    print(f"Comptes de charge : {created} créé(s), {count - created} déjà présent(s).")


if __name__ == "__main__":
    main()
