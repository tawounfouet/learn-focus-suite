"""Jalon J2, lot 5 : avis et notes (R12), commentaires des leçons."""

import secrets
import uuid
from typing import Any

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course, Lesson, Module
from app.modules.community.models import CourseReview
from app.scripts.seed import review_ratings, seed_database
from tests.helpers import csrf, login, register

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
LEARNER = "marie.dupont@example.com"
INSTRUCTOR = "jean.martin@example.com"  # formateur de python-data-science
ADMIN = "camille.laurent@example.com"
COURSE = "python-data-science"


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()  # changer d'utilisateur sans dépendre de la session précédente
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


async def _enroll(client: httpx.AsyncClient, headers: dict[str, str], slug: str = COURSE) -> str:
    course_id: str = (await client.get(f"/api/v1/courses/{slug}")).json()["course"]["id"]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=headers)
    return course_id


async def _lesson(db: AsyncSession, slug: str = COURSE, index: int = 1) -> Lesson:
    course_id = await db.scalar(select(Course.id).where(Course.slug == slug))
    lessons = list(
        await db.scalars(
            select(Lesson)
            .join(Module, Module.id == Lesson.module_id)
            .where(Lesson.course_id == course_id)
            .order_by(Module.position, Lesson.position)
        )
    )
    return lessons[index]


# ---------- Avis et notes ----------


def test_demo_ratings_match_the_mockup() -> None:
    for target in (4.6, 4.7, 4.8, 4.9):
        ratings = review_ratings(target)
        assert sum(ratings) / len(ratings) == pytest.approx(target)


@pytest.mark.usefixtures("seeded")
async def test_reviews_are_public_with_rating_and_distribution(client: httpx.AsyncClient) -> None:
    page = (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()
    assert page["rating"] == 4.8
    assert page["reviewCount"] == 10
    assert page["distribution"] == {"1": 0, "2": 0, "3": 0, "4": 2, "5": 8}
    assert len(page["items"]) == 10
    dates = [item["createdAt"] for item in page["items"]]
    assert dates == sorted(dates, reverse=True)  # les plus récents d'abord
    assert page["mine"] is None
    # Un cours non publié n'expose pas ses avis.
    assert (await client.get("/api/v1/courses/deep-learning/reviews")).status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_one_review_per_learner_updates_the_course_rating(client: httpx.AsyncClient) -> None:
    headers = await _as(client, LEARNER)
    url = f"/api/v1/courses/{COURSE}/reviews/me"
    assert (await client.put(url, json={"rating": 1}, headers=headers)).status_code == 403  # pas inscrit

    await _enroll(client, headers)
    response = await client.put(url, json={"rating": 1, "body": "  Pas pour moi.  "}, headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["body"] == "Pas pour moi."
    page = (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()
    assert page["reviewCount"] == 11
    assert page["rating"] == 4.5  # (48 + 1) / 11 = 4,45 → 4,5
    assert page["mine"]["rating"] == 1
    assert (await client.get(f"/api/v1/courses/{COURSE}")).json()["course"]["rating"] == 4.5

    # Même apprenant : l'avis est modifié, pas dupliqué.
    response = await client.put(url, json={"rating": 5, "body": "Finalement très bien."}, headers=headers)
    assert response.json()["id"] == page["mine"]["id"]
    page = (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()
    assert (page["reviewCount"], page["rating"]) == (11, 4.8)

    assert (await client.delete(url, headers=headers)).status_code == 204
    page = (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()
    assert (page["reviewCount"], page["rating"], page["mine"]) == (10, 4.8, None)
    assert (await client.delete(url, headers=headers)).status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_rating_hidden_below_three_visible_reviews(client: httpx.AsyncClient, db: AsyncSession) -> None:
    course_id = await db.scalar(select(Course.id).where(Course.slug == COURSE))
    reviews = list(await db.scalars(select(CourseReview).where(CourseReview.course_id == course_id)))
    for review in reviews[2:]:
        await db.delete(review)
    await db.commit()
    headers = await _as(client, LEARNER)
    await _enroll(client, headers)
    # Le recalcul se fait à l'écriture d'un avis : deux avis visibles + celui de Marie = 3.
    await client.put(f"/api/v1/courses/{COURSE}/reviews/me", json={"rating": 3}, headers=headers)
    assert (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()["rating"] is not None
    await client.delete(f"/api/v1/courses/{COURSE}/reviews/me", headers=headers)
    page = (await client.get(f"/api/v1/courses/{COURSE}/reviews")).json()
    assert (page["reviewCount"], page["rating"]) == (2, None)
    assert (await client.get(f"/api/v1/courses/{COURSE}")).json()["course"]["rating"] is None


@pytest.mark.usefixtures("seeded")
async def test_review_refusals(client: httpx.AsyncClient) -> None:
    headers = await _as(client, INSTRUCTOR)
    response = await client.put(f"/api/v1/courses/{COURSE}/reviews/me", json={"rating": 5}, headers=headers)
    assert response.status_code == 403  # son propre cours

    headers = await _as(client, LEARNER)
    await _enroll(client, headers)
    for body in ({"rating": 0}, {"rating": 6}, {"rating": 4, "body": "x" * 2001}):
        response = await client.put(f"/api/v1/courses/{COURSE}/reviews/me", json=body, headers=headers)
        assert response.status_code == 422, body

    other = await register(client, email="nouvelle@example.com")
    response = await client.put(
        f"/api/v1/courses/{COURSE}/reviews/me", json={"rating": 5}, headers=csrf(other)
    )
    assert response.status_code == 403
    assert response.json()["code"] == "email_not_verified"


# ---------- Commentaires ----------


@pytest.mark.usefixtures("seeded")
async def test_discussion_with_replies_and_soft_delete(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lesson = await _lesson(db)
    url = f"/api/v1/lessons/{lesson.id}/comments"
    headers = await _as(client, LEARNER)
    assert (await client.get(url)).status_code == 403  # pas inscrit
    await _enroll(client, headers)

    question = await client.post(url, json={"body": "  Pourquoi utiliser pandas ?  "}, headers=headers)
    assert question.status_code == 201, question.text
    assert question.json()["body"] == "Pourquoi utiliser pandas ?"
    question_id = question.json()["id"]

    instructor = await _as(client, INSTRUCTOR)
    reply = await client.post(
        url, json={"body": "Pour ses DataFrame.", "parentId": question_id}, headers=instructor
    )
    assert reply.status_code == 201, reply.text
    # Un seul niveau de réponse.
    nested = await client.post(
        url, json={"body": "Réponse imbriquée", "parentId": reply.json()["id"]}, headers=instructor
    )
    assert nested.status_code == 422

    # L'auteur supprime sa question : elle garde sa place, la réponse reste.
    headers = await _as(client, LEARNER)
    assert (await client.delete(f"/api/v1/comments/{question_id}", headers=headers)).status_code == 204
    items: list[dict[str, Any]] = (await client.get(url)).json()["items"]
    assert [(i["deleted"], i["body"]) for i in items] == [(True, ""), (False, "Pour ses DataFrame.")]
    assert items[1]["parentId"] == question_id
    assert items[1]["author"]["role"] == "instructor"


@pytest.mark.usefixtures("seeded")
async def test_comment_permissions(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lesson = await _lesson(db)
    other_lesson = await _lesson(db, "react-typescript")
    url = f"/api/v1/lessons/{lesson.id}/comments"
    headers = await _as(client, LEARNER)
    await _enroll(client, headers)
    comment_id = (await client.post(url, json={"body": "Mon commentaire"}, headers=headers)).json()["id"]
    for body in ({"body": "x"}, {"body": "x" * 2001}, {"body": "ok ok", "parentId": str(uuid.uuid4())}):
        assert (await client.post(url, json=body, headers=headers)).status_code == 422, body
    # Réponse à un commentaire d'une autre leçon : refusée.
    foreign = f"/api/v1/lessons/{other_lesson.id}/comments"
    assert (await client.post(foreign, json={"body": "Hors sujet"}, headers=headers)).status_code == 403

    # Un autre apprenant inscrit ne supprime pas le commentaire de Marie.
    reviewer = await _as(client, "apprenant.demo01@example.com")
    assert (await client.delete(f"/api/v1/comments/{comment_id}", headers=reviewer)).status_code == 404
    # L'admin lit la discussion et peut supprimer, mais ne publie pas (spec : inscrits et formateur).
    admin = await _as(client, ADMIN)
    assert (await client.get(url)).status_code == 200
    assert (await client.post(url, json={"body": "Message admin"}, headers=admin)).status_code == 403
    assert (await client.delete(f"/api/v1/comments/{comment_id}", headers=admin)).status_code == 204


@pytest.mark.usefixtures("seeded")
async def test_export_lists_reviews_and_comments(client: httpx.AsyncClient, db: AsyncSession) -> None:
    lesson = await _lesson(db)
    headers = await _as(client, LEARNER)
    await _enroll(client, headers)
    await client.put(
        f"/api/v1/courses/{COURSE}/reviews/me", json={"rating": 4, "body": "Bien"}, headers=headers
    )
    await client.post(f"/api/v1/lessons/{lesson.id}/comments", json={"body": "Une question"}, headers=headers)
    export = (await client.get("/api/v1/me/export")).json()
    assert [(r["courseTitle"], r["rating"]) for r in export["reviews"]] == [
        ("Python pour la data science", 4)
    ]
    assert [c["body"] for c in export["comments"]] == ["Une question"]
