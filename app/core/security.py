from datetime import datetime, timedelta, timezone
from uuid import uuid4
from pwdlib import PasswordHash
import jwt
from app.core.config import settings


pwd_context = PasswordHash.recommended()

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": str(user_id),
        "exp": expire,
        "jti": uuid4().hex,
        "type": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)


def create_refresh_token(user_id: int) -> tuple[str, str, int]:
    ttl_seconds = settings.refresh_token_expire_days * 24 * 60 * 60
    expire = datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)
    jti = uuid4().hex
    payload = {
        "sub": str(user_id),
        "exp": expire,
        "jti": jti,
        "type": "refresh",
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)
    return token, jti, ttl_seconds


def decode_token(token: str, expected_type: str) -> dict:
    """解码并校验 token 类型；失败抛 jwt 的异常"""
    payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    if payload.get("type") != expected_type or not payload.get("jti"):
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def decode_access_token(token: str) -> int:
    """返回 user_id；失败抛 jwt 的异常"""
    payload = decode_token(token, expected_type="access")
    return int(payload["sub"])