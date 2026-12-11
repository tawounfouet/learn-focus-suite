"""Routes des avis et des commentaires (docs/API.md, section 2)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.core.rate_limit import limiter
from app.modules.community import service
from app.modules.community.schemas import CommentIn, CommentOut, CommentPage, ReviewIn, ReviewOut, ReviewPage
from app.modules.identity.deps import CurrentAuth, OptionalAuth, VerifiedAuth
from app.modules.notifications.service import NotifierDep

router = APIRouter(tags=["Avis et discussions"])

Cursor = Annotated[str | None, Query(max_length=200)]


@router.get("/lessons/{lesson_id}/comments", response_model=CommentPage)
async def list_comments(
    lesson_id: uuid.UUID, auth: CurrentAuth, db: DbSession, cursor: Cursor = None
) -> CommentPage:
    return await service.list_comments(db, lesson_id, auth.user, cursor)


@router.post("/lessons/{lesson_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
async def add_comment(
    lesson_id: uuid.UUID, body: CommentIn, auth: VerifiedAuth, db: DbSession, notifier: NotifierDep
) -> CommentOut:
    await limiter.hit(f"comment:{auth.user.id}", limit=20, window_s=600)
    return await service.add_comment(db, lesson_id, auth.user, body, notifier=notifier)


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(comment_id: uuid.UUID, auth: CurrentAuth, db: DbSession) -> None:
    await service.delete_comment(db, comment_id, auth.user)


@router.get("/courses/{course_ref}/reviews", response_model=ReviewPage)
async def list_reviews(
    course_ref: str, auth: OptionalAuth, db: DbSession, cursor: Cursor = None
) -> ReviewPage:
    return await service.list_reviews(db, course_ref, auth.user if auth else None, cursor)


@router.put("/courses/{course_ref}/reviews/me", response_model=ReviewOut)
async def save_review(
    course_ref: str, body: ReviewIn, auth: VerifiedAuth, db: DbSession, notifier: NotifierDep
) -> ReviewOut:
    await limiter.hit(f"review:{auth.user.id}", limit=20, window_s=600)
    return await service.save_review(db, course_ref, auth.user, body, notifier=notifier)


@router.delete("/courses/{course_ref}/reviews/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_review(course_ref: str, auth: CurrentAuth, db: DbSession) -> None:
    await service.delete_review(db, course_ref, auth.user)
