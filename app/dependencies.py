from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
import jwt
import redis

from app.database import get_db
from app import models
from app.core.redis import get_redis
from app.core.security import decode_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/users/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    r: redis.Redis = Depends(get_redis),
) -> models.User:
    credentials_exc = HTTPException(
        status_code=401,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token, expected_type="access")
        user_id = int(payload["sub"])
        jti = payload["jti"]
    except (jwt.PyJWTError, KeyError, ValueError):
        raise credentials_exc

    if r.exists(f"blacklist:{jti}"):
        raise credentials_exc

    user = db.get(models.User, user_id)
    if not user:
        raise credentials_exc
    return user