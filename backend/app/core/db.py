"""Moteur SQLAlchemy asynchrone et session par requête."""

import uuid
from collections.abc import AsyncIterator
from datetime import datetime
from typing import Annotated, Any, ClassVar

from fastapi import Depends
from sqlalchemy import MetaData
from sqlalchemy.dialects.postgresql import TIMESTAMP
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import Settings, get_settings
from app.core.tasks import Tasks

# Noms de contraintes stables, pour que les migrations restent lisibles et reproductibles.
NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)
    type_annotation_map: ClassVar[dict[Any, Any]] = {datetime: TIMESTAMP(timezone=True)}


_engine: AsyncEngine | None = None
_sessionmaker: async_sessionmaker[AsyncSession] | None = None


def make_engine(settings: Settings) -> AsyncEngine:
    if settings.database_pool == "null":
        # Fonctions sans état (aperçus Vercel) derrière le pooler de Neon (PgBouncer, mode
        # transaction) : pas de pool local, pas de cache de requêtes préparées, et des noms
        # de requêtes préparées uniques pour qu'aucune ne soit reprise d'une autre connexion.
        return create_async_engine(
            str(settings.database_url),
            poolclass=NullPool,
            connect_args={
                "statement_cache_size": 0,
                "prepared_statement_cache_size": 0,
                "prepared_statement_name_func": lambda: f"__asyncpg_{uuid.uuid4()}__",
            },
        )
    return create_async_engine(
        str(settings.database_url),
        pool_size=settings.database_pool_size,
        pool_pre_ping=True,
    )


def get_engine() -> AsyncEngine:
    global _engine, _sessionmaker
    if _engine is None:
        _engine = make_engine(get_settings())
        _sessionmaker = async_sessionmaker(_engine, expire_on_commit=False)
    return _engine


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    get_engine()
    if _sessionmaker is None:
        raise RuntimeError("Moteur de base de données non initialisé.")
    return _sessionmaker


async def dispose_engine() -> None:
    global _engine, _sessionmaker
    if _engine is not None:
        await _engine.dispose()
    _engine = None
    _sessionmaker = None


async def get_db(_tasks: Tasks) -> AsyncIterator[AsyncSession]:
    """Une session et une transaction par requête : validée si la route réussit, annulée sinon.
    La file des tâches (`_tasks`) est créée avant la session, donc fermée après la validation :
    ses tâches ne partent que si la transaction a réussi (app.core.tasks)."""
    async with get_sessionmaker()() as session, session.begin():
        yield session


# scope="function" : la transaction est validée AVANT l'envoi de la réponse. Une erreur de
# validation (contrainte, conflit) donne donc une réponse d'erreur, jamais un faux succès.
DbSession = Annotated[AsyncSession, Depends(get_db, scope="function")]
