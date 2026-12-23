import asyncio
import os
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest
import redis.asyncio as aioredis

from app.core.config import settings
from main import app

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.getenv("RUN_INTEGRATION_TESTS") != "1",
        reason="Set RUN_INTEGRATION_TESTS=1 with real PostgreSQL and Redis to run integration tests",
    ),
]


async def _flush_redis() -> None:
    tmp_client = aioredis.from_url(settings.redis_url, decode_responses=True)
    try:
        await tmp_client.flushdb()
    finally:
        await tmp_client.aclose()


def test_integration_health_and_metrics_with_real_services():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json() == {"status": "ok", "database": "ok", "redis": "ok"}

        metrics = client.get("/metrics")
        assert metrics.status_code == 200
        text = metrics.text
        assert "http_requests_total" in text
        assert "http_request_duration_seconds_bucket" in text
        assert "db_pool_size" in text
        assert "db_pool_checked_out" in text
        assert "db_pool_checked_in" in text
        assert "db_pool_overflow" in text


def test_integration_auth_todos_and_redis_getdel():
    username = f"it_{uuid4().hex[:12]}"
    asyncio.run(_flush_redis())

    with TestClient(app) as client:
        reg = client.post("/users/register", json={"username": username, "password": "secret123"})
        assert reg.status_code == 201

        login = client.post("/users/login", data={"username": username, "password": "secret123"})
        assert login.status_code == 200
        tokens = login.json()
        headers = {"Authorization": f"Bearer {tokens['access_token']}"}

        # 创建项目、写进度日志并验证关联 Todo 聚合（真实 PostgreSQL）
        proj_res = client.post(
            "/projects",
            json={"name": "pg-project", "description": "integration test", "status": "active"},
            headers=headers,
        )
        assert proj_res.status_code == 201
        project_id = proj_res.json()["id"]

        log_res = client.post(
            f"/projects/{project_id}/logs",
            json={"title": "first milestone", "stage": "dev", "progress_percent": 60},
            headers=headers,
        )
        assert log_res.status_code == 201

        # 创建多条 Todo 并验证真实 PostgreSQL 下的游标分页
        created_ids = []
        for i in range(3):
            res = client.post(
                "/todos",
                json={"title": f"pg-item-{i}", "project_id": project_id},
                headers=headers,
            )
            assert res.status_code == 201
            created_ids.append(res.json()["id"])

        proj_detail = client.get(f"/projects/{project_id}", headers=headers)
        assert proj_detail.status_code == 200
        assert proj_detail.json()["latest_progress"] == 60
        assert proj_detail.json()["todo_total"] == 3

        page1 = client.get("/todos/cursor?limit=2", headers=headers)
        assert page1.status_code == 200
        body1 = page1.json()
        assert body1["has_more"] is True
        assert body1["next_cursor"] is not None

        page2 = client.get(f"/todos/cursor?limit=2&cursor={body1['next_cursor']}", headers=headers)
        assert page2.status_code == 200
        body2 = page2.json()
        assert body2["has_more"] is False
        assert {x["id"] for x in body1["items"] + body2["items"]} == set(created_ids)

        # 验证真实 Redis GETDEL 原子刷新与旧 refresh token 失效
        refreshed = client.post("/users/refresh", json={"refresh_token": tokens["refresh_token"]})
        assert refreshed.status_code == 200
        new_tokens = refreshed.json()
        assert client.post("/users/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401

        # 验证真实 Redis 登出黑名单
        logout = client.post(
            "/users/logout",
            headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
            json={"refresh_token": new_tokens["refresh_token"]},
        )
        assert logout.status_code == 200
        assert (
            client.get("/todos", headers={"Authorization": f"Bearer {new_tokens['access_token']}"}).status_code
            == 401
        )
        assert client.post("/users/refresh", json={"refresh_token": new_tokens["refresh_token"]}).status_code == 401
