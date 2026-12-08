"""Importe tous les modèles pour qu'ils soient enregistrés dans `Base.metadata` (Alembic, tests)."""

from app.core.db import Base
from app.modules.catalog import models as catalog_models
from app.modules.identity import models as identity_models

__all__ = ["Base", "catalog_models", "identity_models"]
