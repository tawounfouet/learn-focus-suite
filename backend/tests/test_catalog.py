"""Catalogue en lecture, sur le jeu de cours de démonstration de la maquette."""

import secrets
import uuid
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError
from app.modules.catalog.models import Course, CourseLevel, CourseStatus, Lesson
from app.modules.catalog.service import ensure_owner
from app.modules.identity.models import User
from app.scripts.seed import seed_database
from tests.helpers import login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
PUBLISHED = 8  # 10 cours dans la maquette, dont un brouillon et un en revue


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _all(client: httpx.AsyncClient, **params: Any) -> list[dict[str, Any]]:
    response = await client.get("/api/v1/courses", params={"limit": 50, **params})
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def _slugs(items: list[dict[str, Any]]) -> list[str]:
    return [item["course"]["slug"] for item in items]


@pytest.mark.usefixtures("seeded")
async def test_seed_imports_the_mockup_catalog_once(db: AsyncSession) -> None:
    assert await db.scalar(select(func.count()).select_from(Course)) == 10
    lessons = await db.scalar(select(func.count()).select_from(Lesson))
    assert lessons is not None
    assert lessons > 50
    assert await seed_database(db, SEED_PASSWORD) == []  # idempotent


@pytest.mark.usefixtures("seeded")
async def test_catalog_lists_published_courses_only_without_an_account(client: httpx.AsyncClient) -> None:
    items = await _all(client)

    assert len(items) == PUBLISHED
    assert "deep-learning" not in _slugs(items)  # brouillon
    assert "nlp-avance" not in _slugs(items)  # en revue
    python = next(i for i in items if i["course"]["slug"] == "python-data-science")
    assert python["course"]["title"] == "Python pour la data science"
    assert python["course"]["priceCents"] is None
    assert python["course"]["rating"] == 4.8
    assert python["course"]["coverUrl"] == "/images/courses/python-data-science.svg"
    assert python["instructor"]["firstName"] == "Jean"
    assert python["lessonCount"] > 0
    assert python["durationMin"] > 0
    assert python["progress"] == 0
    assert python["enrollment"] is None


@pytest.mark.usefixtures("seeded")
async def test_catalog_full_text_search_ignores_accents_and_uses_tags(client: httpx.AsyncClient) -> None:
    assert _slugs(await _all(client, q="pandas")) == ["python-data-science"]
    assert "cybersecurite-intro" in _slugs(await _all(client, q="cybersecurite"))
    assert await _all(client, q="zzzz-introuvable") == []


@pytest.mark.usefixtures("seeded")
async def test_catalog_filters(client: httpx.AsyncClient) -> None:
    data_science = await _all(client, category="Data Science")
    assert data_science
    assert {i["course"]["category"] for i in data_science} == {"Data Science"}

    free = await _all(client, free="true")
    paid = await _all(client, free="false")
    assert len(free) + len(paid) == PUBLISHED
    assert all(i["course"]["priceCents"] is None for i in free)
    assert all(i["course"]["priceCents"] > 0 for i in paid)

    beginners = await _all(client, level="beginner")
    assert all(i["course"]["level"] == "beginner" for i in beginners)

    top = await _all(client, minRating=4.7)
    assert top
    assert all(i["course"]["rating"] >= 4.7 for i in top)


@pytest.mark.usefixtures("seeded")
async def test_catalog_sorts(client: httpx.AsyncClient) -> None:
    by_price = [i["course"]["priceCents"] or 0 for i in await _all(client, sort="price_desc")]
    assert by_price == sorted(by_price, reverse=True)
    by_rating = [i["course"]["rating"] for i in await _all(client, sort="rating")]
    assert by_rating == sorted(by_rating, reverse=True)
    recent = [i["course"]["publishedAt"] for i in await _all(client, sort="recent")]
    assert recent == sorted(recent, reverse=True)


@pytest.mark.usefixtures("seeded")
async def test_catalog_pagination_with_cursor(client: httpx.AsyncClient) -> None:
    seen: list[str] = []
    cursor = None
    pages = 0
    while True:
        params: dict[str, Any] = {"limit": 3, **({"cursor": cursor} if cursor else {})}
        body = (await client.get("/api/v1/courses", params=params)).json()
        seen += _slugs(body["items"])
        pages += 1
        cursor = body["nextCursor"]
        if cursor is None:
            break

    assert pages == 3
    assert sorted(seen) == sorted(_slugs(await _all(client)))
    assert len(set(seen)) == PUBLISHED


async def test_catalog_rejects_invalid_parameters(client: httpx.AsyncClient) -> None:
    for params in ({"category": "Cuisine"}, {"cursor": "%%%"}, {"limit": 500}, {"sort": "random"}):
        response = await client.get("/api/v1/courses", params=params)
        assert response.status_code == 422, params


@pytest.mark.usefixtures("seeded")
async def test_course_detail_by_slug_and_by_id(client: httpx.AsyncClient) -> None:
    by_slug = (await client.get("/api/v1/courses/python-data-science")).json()
    by_id = (await client.get(f"/api/v1/courses/{by_slug['course']['id']}")).json()

    assert by_slug == by_id
    assert all(m["title"] for m in by_slug["modules"])
    lesson_ids = [lesson["id"] for m in by_slug["modules"] for lesson in m["lessons"]]
    assert by_slug["lessonIds"] == lesson_ids
    assert by_slug["lessonCount"] == len(lesson_ids)
    assert by_slug["durationMin"] == sum(m["durationMin"] for m in by_slug["modules"])
    assert by_slug["nextLessonId"] == lesson_ids[0]
    first = by_slug["modules"][0]["lessons"][0]
    assert set(first) == {"id", "title", "type", "access", "durationMin", "completed"}  # pas de contenu


async def test_course_detail_unknown(client: httpx.AsyncClient) -> None:
    assert (await client.get("/api/v1/courses/inexistant")).status_code == 404
    assert (await client.get(f"/api/v1/courses/{uuid.uuid4()}")).status_code == 404


@pytest.mark.usefixtures("seeded")
async def test_unpublished_course_is_visible_to_its_instructor_and_admins_only(
    client: httpx.AsyncClient,
) -> None:
    url = "/api/v1/courses/deep-learning"
    assert (await client.get(url)).status_code == 404  # anonyme

    await login(client, "marie.dupont@example.com", SEED_PASSWORD)
    assert (await client.get(url)).status_code == 404  # apprenante

    await login(client, "sophie.bernard@example.com", SEED_PASSWORD)
    assert (await client.get(url)).status_code == 404  # autre formateur

    await login(client, "jean.martin@example.com", SEED_PASSWORD)
    owner = await client.get(url)
    assert owner.status_code == 200
    assert owner.json()["course"]["status"] == "draft"

    await login(client, "camille.laurent@example.com", SEED_PASSWORD)
    assert (await client.get(url)).status_code == 200


@pytest.mark.usefixtures("seeded")
async def test_ensure_owner(db: AsyncSession) -> None:
    course = await db.scalar(select(Course).where(Course.slug == "deep-learning"))
    jean = await db.scalar(select(User).where(User.email == "jean.martin@example.com"))
    sophie = await db.scalar(select(User).where(User.email == "sophie.bernard@example.com"))
    assert course is not None
    assert jean is not None
    assert sophie is not None

    ensure_owner(course, jean)
    with pytest.raises(ApiError) as exc:
        ensure_owner(course, sophie)
    assert exc.value.status == 404


@pytest.mark.usefixtures("seeded")
async def test_keyset_cursor_is_bound_to_filters_and_signed(client: httpx.AsyncClient) -> None:
    first = (await client.get("/api/v1/courses", params={"limit": 2})).json()
    token = first["nextCursor"]
    assert token
    mismatch = await client.get("/api/v1/courses", params={"limit": 2, "cursor": token, "category": "Design"})
    assert mismatch.status_code == 422
    # Modifier réellement un caractère, même si le curseur finit déjà par "A".
    altered_token = token[:-1] + ("B" if token[-1] == "A" else "A")
    tampered = await client.get("/api/v1/courses", params={"limit": 2, "cursor": altered_token})
    assert tampered.status_code == 422


@pytest.mark.usefixtures("seeded")
@pytest.mark.parametrize("sort", ["popular", "recent", "rating", "price_asc", "price_desc"])
async def test_keyset_paginates_all_sorts_without_duplicates(client: httpx.AsyncClient, sort: str) -> None:
    seen: list[str] = []
    cursor: str | None = None
    for _ in range(10):
        params: dict[str, str | int] = {"limit": 2, "sort": sort}
        if cursor:
            params["cursor"] = cursor
        response = await client.get("/api/v1/courses", params=params)
        assert response.status_code == 200, response.text
        page = response.json()
        seen.extend(_slugs(page["items"]))
        cursor = page["nextCursor"]
        if not cursor:
            break
    assert len(seen) == PUBLISHED
    assert len(set(seen)) == PUBLISHED


@pytest.mark.usefixtures("seeded")
async def test_insert_before_first_page_does_not_duplicate_following_pages(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    original = _slugs(await _all(client))
    first = (await client.get("/api/v1/courses", params={"limit": 2})).json()
    instructor = await db.scalar(select(User).where(User.email == "jean.martin@example.com"))
    assert instructor is not None
    db.add(
        Course(
            slug="new-high-popularity",
            title="Nouveau cours",
            category="Design",
            level=CourseLevel.BEGINNER,
            instructor_id=instructor.id,
            status=CourseStatus.PUBLISHED,
            review_count=999_999,
        )
    )
    await db.commit()
    slugs = _slugs(first["items"])
    cursor = first["nextCursor"]
    while cursor:
        response = await client.get("/api/v1/courses", params={"limit": 2, "cursor": cursor})
        assert response.status_code == 200, response.text
        slugs.extend(_slugs(response.json()["items"]))
        cursor = response.json()["nextCursor"]
    assert sorted(slugs) == sorted(original)
    assert "new-high-popularity" not in slugs


@pytest.mark.usefixtures("seeded")
async def test_catalog_counts_match_course_detail(client: httpx.AsyncClient) -> None:
    # Les compteurs sont calculés pour la seule page (CAT-05) : ils doivent rester ceux de la fiche.
    items = await _all(client)
    assert any(item["learnerCount"] > 0 for item in items)  # apprenants de démonstration
    for item in items:
        detail = (await client.get(f"/api/v1/courses/{item['course']['slug']}")).json()
        assert item["learnerCount"] == detail["learnerCount"], item["course"]["slug"]
        assert item["lessonCount"] == detail["lessonCount"]
        assert item["durationMin"] == detail["durationMin"]
