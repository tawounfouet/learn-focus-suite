"""Aides pour déclarer les types énumérés PostgreSQL à partir d'énumérations Python."""

from enum import StrEnum

from sqlalchemy import Enum as SAEnum


def pg_enum[E: StrEnum](enum_cls: type[E], name: str) -> SAEnum:
    """Type énuméré PostgreSQL stockant les valeurs (et non les noms) de l'énumération Python."""
    return SAEnum(
        enum_cls,
        name=name,
        values_callable=lambda members: [m.value for m in members],
        validate_strings=True,
    )
