"""Réglages de l'application, lus dans l'environnement (préfixe `LH_`) ou un fichier `.env`."""

import os
from functools import lru_cache
from typing import Literal

from pydantic import Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # LH_ENV_FILE choisit le fichier lu (`.env` par défaut) ; vide, aucun fichier n'est lu (tests).
    model_config = SettingsConfigDict(
        env_prefix="LH_", env_file=os.environ.get("LH_ENV_FILE", ".env") or None, extra="ignore"
    )

    environment: Literal["development", "test", "staging", "production"] = "development"

    # Base de données. En recette (Neon), utiliser la connexion directe pour les migrations.
    database_url: PostgresDsn = PostgresDsn("postgresql+asyncpg://learnhub:learnhub@localhost:5432/learnhub")
    database_pool_size: int = 10

    # Secret utilisé pour dériver les jetons CSRF. Obligatoire hors développement.
    secret_key: SecretStr = SecretStr("dev-secret-change-me-dev-secret-change-me")

    # Front et cookies
    frontend_url: str = "http://localhost:8080"
    allowed_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:8080", "http://localhost:4173"]
    )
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

    # Limites de débit par IP. À ne désactiver que pour les tests de bout en bout.
    rate_limit_enabled: bool = True

    # Connexion : verrouillage après trop d'échecs
    login_max_failures: int = 10
    login_lock_seconds: int = 15 * 60

    # Clé séparée pour chiffrer les emails en outbox (pgcrypto) : obligatoire hors développement.
    outbox_encryption_key: SecretStr | None = None

    # E-mails : Mailpit (SMTP) en local, Resend en recette et en production.
    mail_provider: Literal["smtp", "resend"] = "smtp"
    mail_from: str = "LearnHub <no-reply@learnhub.local>"
    mail_reply_to: str | None = None
    resend_api_key: SecretStr | None = None
    resend_api_url: str = "https://api.resend.com"
    smtp_host: str = "127.0.0.1"
    smtp_port: int = 1025
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_starttls: bool = False
    smtp_local_hostname: str = "localhost"

    # Mot de passe des comptes de démonstration (script seed, hors production). Lu dans
    # l'environnement ou dans .env ; sans valeur, un mot de passe aléatoire est généré.
    seed_password: SecretStr | None = None

    # CAPTCHA (Friendly Captcha). Désactivé si aucune clé n'est fournie.
    captcha_api_key: SecretStr | None = None
    captcha_sitekey: str | None = None
    captcha_verify_url: str = "https://global.frcapi.com/api/v2/captcha/siteverify"

    @property
    def captcha_enabled(self) -> bool:
        # Des valeurs vides (`LH_CAPTCHA_API_KEY=` dans .env) désactivent aussi le contrôle.
        return bool(self.captcha_api_key and self.captcha_api_key.get_secret_value() and self.captcha_sitekey)

    @property
    def is_production_like(self) -> bool:
        return self.environment in ("staging", "production")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production_like and settings.secret_key.get_secret_value().startswith("dev-secret"):
        raise RuntimeError("LH_SECRET_KEY doit être défini en recette et en production.")
    # Un environnement exposé ne peut jamais accepter des inscriptions sans CAPTCHA configuré.
    if settings.is_production_like and not settings.captcha_enabled:
        raise RuntimeError(
            "LH_CAPTCHA_API_KEY et LH_CAPTCHA_SITEKEY sont obligatoires en recette et en production."
        )
    if settings.is_production_like and (
        settings.outbox_encryption_key is None or len(settings.outbox_encryption_key.get_secret_value()) < 32
    ):
        raise RuntimeError("LH_OUTBOX_ENCRYPTION_KEY doit contenir au moins 32 caractères.")
    if settings.mail_provider == "resend" and settings.resend_api_key is None:
        raise RuntimeError("LH_RESEND_API_KEY est requise avec LH_MAIL_PROVIDER=resend.")
    return settings
