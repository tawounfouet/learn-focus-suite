"""Réglages : valeurs vides du fichier .env, mot de passe des données de démonstration."""

import pytest
from pydantic import SecretStr

from app.core.config import Settings


def test_captcha_disabled_when_keys_are_missing_or_empty() -> None:
    assert not Settings(captcha_api_key=None, captcha_sitekey=None).captcha_enabled
    # `LH_CAPTCHA_API_KEY=` et `LH_CAPTCHA_SITEKEY=` laissés vides dans .env.
    assert not Settings(captcha_api_key=SecretStr(""), captcha_sitekey="").captcha_enabled
    assert not Settings(captcha_api_key=SecretStr("cle"), captcha_sitekey="").captcha_enabled


def test_captcha_enabled_with_both_keys() -> None:
    assert Settings(captcha_api_key=SecretStr("cle"), captcha_sitekey="site").captcha_enabled


def test_seed_password_read_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LH_SEED_PASSWORD", "mot-de-passe-de-test")
    settings = Settings()
    assert settings.seed_password is not None
    assert settings.seed_password.get_secret_value() == "mot-de-passe-de-test"
