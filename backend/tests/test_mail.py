"""Envoi des e-mails : rendu HTML, client Resend (en-têtes, idempotence, nouvelles tentatives)."""

import json
import secrets
from collections.abc import Iterator

import httpx
import pytest

from app.core.config import get_settings
from app.core.mail import (
    Mail,
    MemoryMailer,
    RedirectMailer,
    ResendMailer,
    SmtpMailer,
    get_mailer,
    render_html,
)

# Clé factice générée à l'exécution : aucune clé, même fausse, n'est écrite dans le dépôt.
FAKE_KEY = "re_" + secrets.token_hex(12)

MAIL = Mail(
    to="marie.dupont@example.com",
    subject="Confirmez votre adresse e-mail",
    text=(
        "Bonjour Marie <script>,\n\nOuvrez ce lien :\n\n"
        "https://app.learnhub.test/verify-email?token=abc\n\nÀ bientôt"
    ),
    tag="verify_email",
    action_label="Confirmer mon adresse",
)


@pytest.fixture
def resend(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("LH_MAIL_PROVIDER", "resend")
    monkeypatch.setenv("LH_RESEND_API_KEY", FAKE_KEY)
    monkeypatch.setenv("LH_MAIL_FROM", "LearnHub <no-reply@mail.learnhub.test>")
    monkeypatch.setenv("LH_MAIL_REPLY_TO", "support@learnhub.test")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _transport(*responses: httpx.Response | Exception) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    seen: list[httpx.Request] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    return httpx.MockTransport(handler), seen


def test_html_version_escapes_text_and_turns_a_lone_link_into_a_button() -> None:
    rendered = render_html(MAIL)

    assert "Bonjour Marie &lt;script&gt;," in rendered
    assert "<script>" not in rendered
    assert rendered.count('href="https://app.learnhub.test/verify-email?token=abc"') == 2  # bouton + secours
    assert "Confirmer mon adresse</a>" in rendered
    assert '<html lang="fr">' in rendered


@pytest.mark.usefixtures("resend")
def test_provider_selection() -> None:
    assert isinstance(get_mailer(), ResendMailer)


def test_smtp_is_the_default_provider() -> None:
    assert isinstance(get_mailer(), SmtpMailer)


def test_resend_requires_an_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LH_MAIL_PROVIDER", "resend")
    monkeypatch.delenv("LH_RESEND_API_KEY", raising=False)
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="LH_RESEND_API_KEY"):
        get_settings()
    get_settings.cache_clear()


@pytest.mark.usefixtures("resend")
async def test_resend_request() -> None:
    transport, seen = _transport(httpx.Response(200, json={"id": "email-1"}))

    await ResendMailer(transport=transport).send(MAIL)

    assert len(seen) == 1
    request = seen[0]
    assert request.method == "POST"
    assert str(request.url) == "https://api.resend.com/emails"
    assert request.headers["Authorization"] == f"Bearer {FAKE_KEY}"
    assert request.headers["Idempotency-Key"] == MAIL.key
    body = json.loads(request.content)
    assert body["from"] == "LearnHub <no-reply@mail.learnhub.test>"
    assert body["to"] == ["marie.dupont@example.com"]
    assert body["reply_to"] == "support@learnhub.test"
    assert body["subject"] == "Confirmez votre adresse e-mail"
    assert body["text"] == MAIL.text
    assert "Confirmer mon adresse" in body["html"]
    assert body["tags"] == [{"name": "category", "value": "verify_email"}]


@pytest.mark.usefixtures("resend")
async def test_resend_retries_server_errors_with_the_same_idempotency_key() -> None:
    transport, seen = _transport(
        httpx.Response(500),
        httpx.Response(429, headers={"retry-after": "0"}),
        httpx.Response(200, json={"id": "email-1"}),
    )

    await ResendMailer(transport=transport, base_delay=0).send(MAIL)

    assert len(seen) == 3
    assert {r.headers["Idempotency-Key"] for r in seen} == {MAIL.key}


@pytest.mark.usefixtures("resend")
async def test_resend_does_not_retry_a_definitive_refusal(caplog: pytest.LogCaptureFixture) -> None:
    transport, seen = _transport(httpx.Response(403, json={"message": "The domain is not verified"}))

    await ResendMailer(transport=transport, base_delay=0).send(MAIL)  # ne lève pas

    assert len(seen) == 1
    assert "domain is not verified" in caplog.text


@pytest.mark.usefixtures("resend")
async def test_resend_gives_up_after_three_network_errors(caplog: pytest.LogCaptureFixture) -> None:
    transport, seen = _transport(*[httpx.ConnectError("injoignable")] * 3)

    await ResendMailer(transport=transport, base_delay=0).send(MAIL)  # ne lève pas

    assert len(seen) == 3
    assert "Échec d'envoi Resend" in caplog.text


def test_each_mail_has_its_own_idempotency_key() -> None:
    other = Mail(to=MAIL.to, subject=MAIL.subject, text=MAIL.text)
    assert other.key != MAIL.key


async def test_redirect_sends_everything_to_one_inbox() -> None:
    memory = MemoryMailer()
    mailer = RedirectMailer(memory, "apercus@learnhub.test")
    await mailer.send(Mail(to="marie@exemple.fr", subject="Confirmez votre adresse", text="Bonjour"))
    assert [(m.to, m.subject) for m in memory.outbox] == [
        ("apercus@learnhub.test", "[pour marie@exemple.fr] Confirmez votre adresse")
    ]


def test_redirect_wraps_the_configured_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LH_MAIL_REDIRECT_TO", "apercus@learnhub.test")
    get_settings.cache_clear()
    try:
        assert isinstance(get_mailer(), RedirectMailer)
    finally:
        get_settings.cache_clear()
