"""Fichiers à effacer du stockage (remplacés ou retirés), écrits dans la transaction qui les retire."""

from datetime import datetime

from sqlalchemy import Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class StorageGarbage(Base):
    __tablename__ = "storage_garbage"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    discarded_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)
