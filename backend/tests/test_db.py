"""Moteur de base de données : pool dans l'API (serveurs) ou aucun pool (aperçus Vercel)."""

from sqlalchemy import text
from sqlalchemy.pool import AsyncAdaptedQueuePool, NullPool

from app.core.config import Settings
from app.core.db import make_engine
from tests.conftest import TEST_DB_URL


async def test_queue_pool_by_default() -> None:
    engine = make_engine(Settings(database_url=TEST_DB_URL))
    assert isinstance(engine.pool, AsyncAdaptedQueuePool)
    await engine.dispose()


async def test_null_pool_without_prepared_statement_cache() -> None:
    engine = make_engine(Settings(database_url=TEST_DB_URL, database_pool="null"))
    assert isinstance(engine.pool, NullPool)
    try:
        # Deux exécutions de la même requête : sans cache, chacune est préparée à nouveau.
        for _ in range(2):
            async with engine.connect() as conn:
                assert (await conn.execute(text("SELECT 1"))).scalar_one() == 1
    finally:
        await engine.dispose()
