from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
import jwt
import redis

from app.database import get_db
from app import models
from app.schemas import UserCreate, UserOut, Token, RefreshRequest, LogoutRequest
from app.core.rate_limit import (
    check_login_lockout,
    clear_login_failures,
    rate_limit,
    record_login_failure,
)
from app.core.redis import get_redis
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.dependencies import oauth2_scheme

router = APIRouter(prefix="/users", tags=["users"])


@router.post(
    "/register",
    response_model=UserOut,
    status_code=201,
    dependencies=[Depends(rate_limit("register"))],
)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    exists = db.query(models.User).filter(models.User.username == user_in.username).first()
    if exists:
        raise HTTPException(status_code=409, detail="Username already exists")

    user = models.User(
        username=user_in.username,
        hashed_password=hash_password(user_in.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username already exists") from None
    db.refresh(user)
    return user


@router.post(
    "/login",
    response_model=Token,
    dependencies=[Depends(rate_limit("login"))],
)
def login(
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
    r: redis.Redis = Depends(get_redis),
):
    check_login_lockout(form.username, r)

    user = db.query(models.User).filter(models.User.username == form.username).first()
    if not user or not verify_password(form.password, user.hashed_password):
        record_login_failure(form.username, r)
        raise HTTPException(status_code=401, detail="Incorrect username or password")

    clear_login_failures(form.username, r)
    access_token = create_access_token(user.id)
    refresh_token, jti, ttl = create_refresh_token(user.id)
    r.set(f"refresh:{jti}", str(user.id), ex=ttl)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.post(
    "/refresh",
    response_model=Token,
    dependencies=[Depends(rate_limit("refresh"))],
)
def refresh(
    body: RefreshRequest,
    db: Session = Depends(get_db),
    r: redis.Redis = Depends(get_redis),
):
    invalid_exc = HTTPException(status_code=401, detail="Invalid or expired refresh token")
    try:
        payload = decode_token(body.refresh_token, expected_type="refresh")
        user_id = int(payload["sub"])
        jti = payload["jti"]
    except (jwt.PyJWTError, KeyError, ValueError):
        raise invalid_exc

    # 原子读取并删除旧 refresh token，避免并发刷新竞态导致同一 token 被重复使用
    stored_user_id = r.getdel(f"refresh:{jti}")
    if stored_user_id != str(user_id):
        raise invalid_exc

    user = db.get(models.User, user_id)
    if not user:
        raise invalid_exc

    new_access_token = create_access_token(user.id)
    new_refresh_token, new_jti, ttl = create_refresh_token(user.id)
    r.set(f"refresh:{new_jti}", str(user.id), ex=ttl)
    return {
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer",
    }


@router.post("/logout")
def logout(
    body: LogoutRequest | None = None,
    token: str = Depends(oauth2_scheme),
    r: redis.Redis = Depends(get_redis),
):
    try:
        payload = decode_token(token, expected_type="access")
        user_id = str(payload["sub"])
        jti = payload["jti"]
        exp = int(payload["exp"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Could not validate credentials")

    remaining = max(exp - int(datetime.now(timezone.utc).timestamp()), 1)
    r.set(f"blacklist:{jti}", "1", ex=remaining)

    if body and body.refresh_token:
        try:
            refresh_payload = decode_token(body.refresh_token, expected_type="refresh")
            if str(refresh_payload.get("sub")) == user_id:
                r.delete(f"refresh:{refresh_payload['jti']}")
        except (jwt.PyJWTError, KeyError):
            pass

    return {"message": "Logged out"}