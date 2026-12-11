"""Schémas des avis et des commentaires (docs/API.md, section 2)."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import Field, StringConstraints

from app.modules.catalog.schemas import PublicUserOut
from app.modules.identity.schemas import CamelModel

CommentBody = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=2000)]
ReviewBody = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class CommentIn(CamelModel):
    body: CommentBody
    parent_id: uuid.UUID | None = None


class CommentOut(CamelModel):
    id: uuid.UUID
    author: PublicUserOut
    # Vide pour un commentaire supprimé : il garde sa place, ses réponses restent.
    body: str
    created_at: datetime
    parent_id: uuid.UUID | None = None
    deleted: bool


class CommentPage(CamelModel):
    items: list[CommentOut]
    next_cursor: str | None


class ReviewIn(CamelModel):
    rating: int = Field(ge=1, le=5)
    body: ReviewBody = ""


class ReviewOut(CamelModel):
    id: uuid.UUID
    author: PublicUserOut
    rating: int
    body: str
    created_at: datetime
    updated_at: datetime


class ReviewDistribution(CamelModel):
    one: int = Field(alias="1")
    two: int = Field(alias="2")
    three: int = Field(alias="3")
    four: int = Field(alias="4")
    five: int = Field(alias="5")


class ReviewPage(CamelModel):
    rating: float | None  # null sous 3 avis visibles (R12)
    review_count: int
    distribution: ReviewDistribution
    items: list[ReviewOut]
    next_cursor: str | None
    # Avis de l'appelant, même masqué, pour pré-remplir le formulaire.
    mine: ReviewOut | None = None
