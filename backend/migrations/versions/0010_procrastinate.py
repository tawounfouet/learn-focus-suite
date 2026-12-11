"""Jalon J2, clôture : schéma de procrastinate (file des tâches planifiées, ADR 0008).

Révision : 0010_procrastinate
Précédente : 0009_notifications

Le schéma vient du paquet procrastinate installé (version épinglée `~=3.12` dans pyproject.toml).
"""

from collections.abc import Sequence
from importlib import resources

from alembic import op
from procrastinate.contrib.alembic.migrations_utils import execute_script

revision: str = "0010_procrastinate"
down_revision: str | None = "0009_notifications"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "procrastinate_events",
    "procrastinate_periodic_defers",
    "procrastinate_jobs",
    "procrastinate_workers",
)
TYPES = (
    "procrastinate_job_to_defer_v2",
    "procrastinate_job_status",
    "procrastinate_job_event_type",
    "procrastinate_lock_mode",
)


def upgrade() -> None:
    execute_script((resources.files("procrastinate.sql") / "schema.sql").read_text(encoding="utf-8"))


def downgrade() -> None:
    for table in TABLES:
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE")
    # Fonctions de procrastinate : toutes préfixées, quelles que soient leurs signatures.
    op.execute(
        """
        DO $$
        DECLARE f record;
        BEGIN
          FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
                   JOIN pg_namespace n ON n.oid = p.pronamespace
                   WHERE n.nspname = current_schema() AND p.proname LIKE 'procrastinate\\_%'
          LOOP
            EXECUTE 'DROP FUNCTION ' || f.signature || ' CASCADE';
          END LOOP;
        END $$;
        """
    )
    for type_name in TYPES:
        op.execute(f"DROP TYPE IF EXISTS {type_name} CASCADE")
