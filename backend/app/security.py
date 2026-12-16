import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid

from fastapi import Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.errors import AppError
from app.models import User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def hash_password(password: str) -> str:
    """Hash a password with scrypt and a random 16-byte salt."""
    salt = secrets.token_bytes(16)
    n, r, p = 16384, 8, 1
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=32)
    return f"scrypt${n}${r}${p}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    """Verify a password against a stored scrypt hash in constant time."""
    try:
        scheme, n_s, r_s, p_s, salt_hex, hash_hex = stored.split("$")
        if scheme != "scrypt":
            return False
        dk = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(bytes.fromhex(hash_hex)),
        )
        return hmac.compare_digest(dk, bytes.fromhex(hash_hex))
    except (ValueError, TypeError):
        return False


def create_access_token(user: User) -> str:
    """Sign an HS256 JWT access token for an active user."""
    now_ts = int(time.time())
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": str(user.id),
                "username": user.username,
                "role": user.role.value,
                "iat": now_ts,
                "exp": now_ts + settings.jwt_expire_minutes * 60,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(settings.jwt_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    """Verify HS256 JWT signature and expiration, returning claims."""
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(settings.jwt_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("signature mismatch")
        header = json.loads(_b64url_decode(header_b64))
        if header.get("alg") != "HS256":
            raise ValueError("unsupported alg")
        claims = json.loads(_b64url_decode(payload_b64))
        if int(claims.get("exp", 0)) <= int(time.time()):
            raise ValueError("token expired")
        return claims
    except Exception as exc:
        raise AppError(401, "INVALID_TOKEN", "Недействительный или истёкший токен") from exc


def _resolve_user(token: str | None, db: Session) -> User:
    if not token:
        raise AppError(401, "UNAUTHORIZED", "Требуется авторизация")
    claims = decode_access_token(token)
    try:
        user_id = uuid.UUID(str(claims.get("sub", "")))
    except ValueError as exc:
        raise AppError(401, "INVALID_TOKEN", "Недействительный токен") from exc
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise AppError(401, "UNAUTHORIZED", "Пользователь не найден или отключён")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    token = credentials.credentials if credentials else None
    return _resolve_user(token, db)


def get_current_user_sse(
    token: str | None = Query(None, description="JWT-токен для EventSource"),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    resolved = credentials.credentials if credentials else token
    return _resolve_user(resolved, db)


def require_manager(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.MANAGER:
        raise AppError(403, "FORBIDDEN", "Недостаточно прав: требуется роль Управляющего")
    return user
