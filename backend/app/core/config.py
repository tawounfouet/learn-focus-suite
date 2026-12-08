"""Réglages de l'application, lus dans l'environnement (préfixe `LH_`) ou un fichier `.env`."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="LH_", env_file=".env", extra="ignore")

    environment: Literal["development", "test", "staging", "production"] = "development"

    # Base de données. En recette (Neon), utiliser la connexion directe pour les migrations.
    database_url: PostgresDsn = PostgresDsn("postgresql+asyncpg://learnhub:learnhub@localhost:5432/learnhub")
    database_pool_size: int = 10

    # Secret utilisé pour dériver les jetons CSRF. Obligatoire hors développement.
    secret_key: SecretStr = SecretStr("dev-secret-change-me-dev-secret-change-me")

    # Front et cookies
    frontend_url: str = "http://localhost:5173"
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    cookie_name: str = "lh_session"
    cookie_secure: bool = True
    cookie_domain: str | None = None

    # Sessions (secondes)
    session_idle_timeout: int = 12 * 3600
    session_remember_idle_timeout: int = 30 * 24 * 3600
    session_max_age: int = 30 * 24 * 3600

    # Jetons envoyés par e-mail (secondes)
    verify_token_ttl: int = 48 * 3600
    reset_token_ttl: int = 3600

    # Connexion : verrouillage après trop d'échecs
    login_max_failures: int = 10
    login_lock_seconds: int = 15 * 60

    # E-mails (Mailpit en local)
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_starttls: bool = False
    mail_from: str = "LearnHub <no-reply@learnhub.local>"

    # CAPTCHA (Friendly Captcha). Désactivé si aucune clé n'est fournie.
    captcha_api_key: SecretStr | None = None
    captcha_sitekey: str | None = None
    captcha_verify_url: str = "https://global.frcapi.com/api/v2/captcha/siteverify"

    @property
    def captcha_enabled(self) -> bool:
        return self.captcha_api_key is not None and self.captcha_sitekey is not None

    @property
    def is_production_like(self) -> bool:
        return self.environment in ("staging", "production")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production_like and settings.secret_key.get_secret_value().startswith("dev-secret"):
        raise RuntimeError("LH_SECRET_KEY doit être défini en recette et en production.")
    return settings
