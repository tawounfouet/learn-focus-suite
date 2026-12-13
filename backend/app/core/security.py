"""Mots de passe (Argon2id), jetons aléatoires et jetons CSRF."""

import hashlib
import hmac
import secrets
from functools import lru_cache
from importlib import resources

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings

PASSWORD_MIN_LENGTH = 12
PASSWORD_MAX_LENGTH = 128

# Paramètres par défaut d'argon2-cffi : Argon2id, conformes aux recommandations OWASP.
_hasher = PasswordHasher()

# Empreinte factice : la vérification prend le même temps qu'un compte existe ou non.
_DUMMY_HASH = _hasher.hash("compte-inexistant-pour-egaliser-le-temps")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


# Argon2id prend environ 100 ms de calcul : appelé directement dans une route asynchrone, il
# bloquerait toutes les autres requêtes du processus pendant ce temps. argon2-cffi libère le GIL,
# le calcul part donc sur un fil du pool d'AnyIO.
async def hash_password_async(password: str) -> str:
    return await run_in_threadpool(hash_password, password)


async def verify_password_async(password_hash: str | None, password: str) -> bool:
    return await run_in_threadpool(verify_password, password_hash, password)


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


@lru_cache
def _common_passwords() -> frozenset[str]:
    text = resources.files("app.core").joinpath("common_passwords.txt").read_text(encoding="utf-8")
    return frozenset(line.strip().lower() for line in text.splitlines() if line.strip())


def password_problem(password: str, *, personal: tuple[str, ...] = ()) -> str | None:
    """Renvoie la raison du refus d'un mot de passe, ou `None` s'il est acceptable."""
    if len(password) < PASSWORD_MIN_LENGTH:
        return f"Le mot de passe doit contenir au moins {PASSWORD_MIN_LENGTH} caractères."
    if len(password) > PASSWORD_MAX_LENGTH:
        return f"Le mot de passe ne doit pas dépasser {PASSWORD_MAX_LENGTH} caractères."
    lowered = password.lower()
    if lowered in _common_passwords() or len(set(lowered)) < 4:
        return "Ce mot de passe est trop courant. Choisissez-en un autre."
    for value in personal:
        value = value.lower().strip()
        if len(value) >= 4 and value in lowered:
            return "Le mot de passe ne doit pas contenir votre nom ou votre adresse e-mail."
    return None


def new_token() -> str:
    """Jeton aléatoire de 256 bits, encodé pour une URL ou un cookie."""
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> bytes:
    """Seule l'empreinte des jetons est stockée en base."""
    return hashlib.sha256(token.encode()).digest()


def csrf_token_for(session_token_hash: bytes) -> str:
    """Jeton CSRF dérivé de la session : rien à stocker, invalide dès que la session change."""
    key = get_settings().secret_key.get_secret_value().encode()
    return hmac.new(key, b"csrf:" + session_token_hash, hashlib.sha256).hexdigest()


def csrf_matches(session_token_hash: bytes, candidate: str | None) -> bool:
    return candidate is not None and hmac.compare_digest(csrf_token_for(session_token_hash), candidate)
