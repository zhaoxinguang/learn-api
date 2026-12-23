from fastapi import Depends, HTTPException, Request
import redis.asyncio as aioredis

from app.core.config import settings
from app.core.redis import get_redis


def _get_client_ip(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def rate_limit(
    scope: str,
    max_requests: int | None = None,
    window_seconds: int | None = None,
):
    """基于异步 Redis 的按 IP 固定窗口限流依赖，用于保护认证等敏感接口。"""

    async def dependency(
        request: Request,
        r: aioredis.Redis = Depends(get_redis),
    ) -> None:
        if not settings.rate_limit_enabled:
            return

        limit = max_requests if max_requests is not None else settings.auth_rate_limit_requests
        window = window_seconds if window_seconds is not None else settings.auth_rate_limit_window_seconds
        key = f"ratelimit:{scope}:{_get_client_ip(request)}"

        count = int(await r.incr(key))
        if count == 1 or int(await r.ttl(key)) < 0:
            await r.expire(key, window)

        if count > limit:
            retry_after = max(int(await r.ttl(key)), 1)
            raise HTTPException(
                status_code=429,
                detail="Too many requests, please try again later",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency


def _login_fail_key(username: str) -> str:
    return f"login_fail:{username}"


async def check_login_lockout(username: str, r: aioredis.Redis) -> None:
    """登录前检查账号是否因连续输错密码处于临时锁定状态。"""
    if not settings.rate_limit_enabled:
        return

    key = _login_fail_key(username)
    raw = await r.get(key)
    if raw is not None and int(raw) >= settings.login_fail_max_attempts:
        retry_after = max(int(await r.ttl(key)), 1)
        raise HTTPException(
            status_code=429,
            detail="Too many failed login attempts, please try again later",
            headers={"Retry-After": str(retry_after)},
        )


async def record_login_failure(username: str, r: aioredis.Redis) -> None:
    if not settings.rate_limit_enabled:
        return

    key = _login_fail_key(username)
    count = int(await r.incr(key))
    if count == 1 or int(await r.ttl(key)) < 0:
        await r.expire(key, settings.login_lockout_seconds)


async def clear_login_failures(username: str, r: aioredis.Redis) -> None:
    await r.delete(_login_fail_key(username))
