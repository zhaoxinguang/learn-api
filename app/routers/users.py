import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
import jwt
import redis.asyncio as aioredis
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app import models
from app.core.rate_limit import (
    check_login_lockout,
    clear_login_failures,
    rate_limit,
    record_login_failure,
)
from app.core.redis import get_redis
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.database import get_db
from app.dependencies import get_current_user, oauth2_scheme
from app.schemas import LogoutRequest, RefreshRequest, Token, UserCreate, UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.post(
    "/register",
    response_model=UserOut,
    status_code=201,
    dependencies=[Depends(rate_limit("register"))],
)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    exists = await db.scalar(select(models.User).where(models.User.username == user_in.username))
    if exists:
        raise HTTPException(status_code=409, detail="Username already exists")

    # Argon2 是 CPU 密集型运算，放到线程池执行避免阻塞异步事件循环
    hashed = await asyncio.to_thread(hash_password, user_in.password)
    user = models.User(
        username=user_in.username,
        hashed_password=hashed,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Username already exists") from None
    await db.refresh(user)
    return user


@router.post(
    "/login",
    response_model=Token,
    dependencies=[Depends(rate_limit("login"))],
)
async def login(
    form: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
    r: aioredis.Redis = Depends(get_redis),
):
    await check_login_lockout(form.username, r)

    user = await db.scalar(select(models.User).where(models.User.username == form.username))
    password_ok = (
        await asyncio.to_thread(verify_password, form.password, user.hashed_password)
        if user is not None
        else False
    )
    if not user or not password_ok:
        await record_login_failure(form.username, r)
        raise HTTPException(status_code=401, detail="Incorrect username or password")

    await clear_login_failures(form.username, r)
    access_token = create_access_token(user.id)
    refresh_token, jti, ttl = create_refresh_token(user.id)
    await r.set(f"refresh:{jti}", str(user.id), ex=ttl)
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
async def refresh(
    body: RefreshRequest,
    db: AsyncSession = Depends(get_db),
    r: aioredis.Redis = Depends(get_redis),
):
    invalid_exc = HTTPException(status_code=401, detail="Invalid or expired refresh token")
    try:
        payload = decode_token(body.refresh_token, expected_type="refresh")
        user_id = int(payload["sub"])
        jti = payload["jti"]
    except (jwt.PyJWTError, KeyError, ValueError):
        raise invalid_exc

    # 原子读取并删除旧 refresh token，避免并发刷新竞态导致同一 token 被重复使用
    stored_user_id = await r.getdel(f"refresh:{jti}")
    if stored_user_id != str(user_id):
        raise invalid_exc

    user = await db.get(models.User, user_id)
    if not user:
        raise invalid_exc

    new_access_token = create_access_token(user.id)
    new_refresh_token, new_jti, ttl = create_refresh_token(user.id)
    await r.set(f"refresh:{new_jti}", str(user.id), ex=ttl)
    return {
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer",
    }


@router.get("/me", response_model=UserOut)
async def get_me(current_user: models.User = Depends(get_current_user)):
    return current_user


@router.post("/logout")
async def logout(
    body: LogoutRequest | None = None,
    token: str = Depends(oauth2_scheme),
    r: aioredis.Redis = Depends(get_redis),
):
    try:
        payload = decode_token(token, expected_type="access")
        user_id = str(payload["sub"])
        jti = payload["jti"]
        exp = int(payload["exp"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Could not validate credentials")

    remaining = max(exp - int(datetime.now(timezone.utc).timestamp()), 1)
    await r.set(f"blacklist:{jti}", "1", ex=remaining)

    if body and body.refresh_token:
        try:
            refresh_payload = decode_token(body.refresh_token, expected_type="refresh")
            if str(refresh_payload.get("sub")) == user_id:
                await r.delete(f"refresh:{refresh_payload['jti']}")
        except (jwt.PyJWTError, KeyError):
            pass

    return {"message": "Logged out"}
