"""Comptes de démonstration (hors production) : `python -m app.scripts.seed`.

Reprend les trois comptes de la maquette : Marie Dupont (apprenante), Jean Martin (formateur),
Camille Laurent (administratrice). Le catalogue de démonstration sera ajouté avec les routes
du catalogue. Le script est idempotent : relancé, il ne crée pas de doublon.

Le mot de passe vient de `LH_SEED_PASSWORD`. Sans cette variable, un mot de passe aléatoire est
généré et affiché une seule fois : aucun mot de passe n'est écrit dans le dépôt.
"""

import asyncio
import os
import secrets

from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.security import hash_password
from app.modules.identity.models import DEFAULT_PREFERENCES, User, UserRole
from app.modules.identity.service import utcnow

DEMO_ACCOUNTS = (
    ("Marie", "Dupont", "marie.dupont@example.com", UserRole.LEARNER),
    ("Jean", "Martin", "jean.martin@example.com", UserRole.INSTRUCTOR),
    ("Camille", "Laurent", "camille.laurent@example.com", UserRole.ADMIN),
)


async def seed() -> None:
    if get_settings().environment == "production":
        raise SystemExit("Refusé : pas de comptes de démonstration en production.")
    password = os.environ.get("LH_SEED_PASSWORD") or secrets.token_urlsafe(12)
    created = False
    async with get_sessionmaker()() as db, db.begin():
        for first_name, last_name, email, role in DEMO_ACCOUNTS:
            if await db.scalar(select(User.id).where(User.email == email)):
                print(f"Déjà présent : {email}")
                continue
            db.add(
                User(
                    email=email,
                    first_name=first_name,
                    last_name=last_name,
                    role=role,
                    password_hash=hash_password(password),
                    email_verified_at=utcnow(),
                    preferences=dict(DEFAULT_PREFERENCES),
                    interests=[],
                )
            )
            print(f"Créé : {email} ({role.value})")
            created = True
    if created and not os.environ.get("LH_SEED_PASSWORD"):
        print(f"Mot de passe des comptes de démonstration : {password}")
    await dispose_engine()


if __name__ == "__main__":
    asyncio.run(seed())
