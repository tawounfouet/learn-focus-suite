"""Catalogue en lecture (docs/API.md, section 2) : GET /courses et GET /courses/{idOrSlug}."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.core.db import DbSession
from app.core.errors import validation_error
from app.modules.catalog import service
from app.modules.catalog.models import CATEGORIES, CourseLevel
from app.modules.catalog.schemas import CourseDetailOut, CoursePage, CourseSort
from app.modules.identity.deps import OptionalAuth

router = APIRouter(tags=["Catalogue et contenu"])


@router.get("/courses", response_model=CoursePage)
async def list_courses(
    db: DbSession,
    auth: OptionalAuth,
    q: Annotated[str | None, Query(max_length=100, description="Recherche plein texte, sans accents")] = None,
    category: Annotated[str | None, Query(description="Une des 8 catégories")] = None,
    level: CourseLevel | None = None,
    free: bool | None = None,
    min_rating: Annotated[float | None, Query(alias="minRating", ge=1, le=5)] = None,
    sort: CourseSort = "popular",
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
) -> CoursePage:
    if category is not None and category not in CATEGORIES:
        raise validation_error("Catégorie inconnue.", "category")
    filters = service.CatalogFilters(
        q=q,
        category=category,
        level=level,
        free=free,
        min_rating=min_rating,
        sort=sort,
        limit=limit,
        cursor=cursor,
    )
    return await service.list_catalog(db, filters, auth.user if auth else None)


@router.get("/courses/{id_or_slug}", response_model=CourseDetailOut)
async def get_course(id_or_slug: str, db: DbSession, auth: OptionalAuth) -> CourseDetailOut:
    return await service.get_course_detail(db, id_or_slug, auth.user if auth else None)
