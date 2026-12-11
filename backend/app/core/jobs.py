"""Tâches planifiées avec procrastinate, file stockée dans PostgreSQL (ADR 0008).

Les tâches des requêtes passent par `app.core.tasks` (après validation de la transaction) et les
e-mails par l'outbox durable. procrastinate porte ce qui doit tourner à heure fixe, sur un seul
worker à la fois même si plusieurs sont lancés (verrous de la table `procrastinate_periodic_defers`).

Le schéma de procrastinate est créé par la migration Alembic `0010_procrastinate`. Une montée de
version de procrastinate qui apporte des fichiers SQL dans `procrastinate/sql/migrations` demande
une nouvelle migration Alembic qui les exécute (`run_procrastinate_sql`).
"""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from procrastinate import App, PsycopgConnector

from app.core.config import get_settings


def psycopg_conninfo(database_url: str) -> str:
    """URL SQLAlchemy (`postgresql+asyncpg://…`) vers une URL libpq pour psycopg."""
    parts = urlsplit(database_url)
    scheme = parts.scheme.split("+", 1)[0]
    query = [("sslmode", value) if key == "ssl" else (key, value) for key, value in parse_qsl(parts.query)]
    return urlunsplit((scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


jobs = App(
    connector=PsycopgConnector(conninfo=psycopg_conninfo(str(get_settings().database_url))),
    # Les modules qui déclarent des tâches, importés par le worker.
    import_paths=["app.modules.notifications.jobs"],
)
