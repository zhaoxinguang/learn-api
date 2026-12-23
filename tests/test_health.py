from fastapi.testclient import TestClient

from app.core.redis import get_redis
from app.database import get_db
from main import app


def test_health_live(client):
    r = client.get("/health/live")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "ok", "redis": "ok"}


def test_health_db_unavailable(fake_redis):
    class BrokenSession:
        async def execute(self, *args, **kwargs):
            raise RuntimeError("db connection lost")

    async def override_broken_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = override_broken_db
    app.dependency_overrides[get_redis] = lambda: fake_redis
    try:
        with TestClient(app) as client:
            r = client.get("/health")
        assert r.status_code == 503
        assert r.json() == {"status": "error", "database": "unavailable", "redis": "ok"}
    finally:
        app.dependency_overrides.clear()


def test_health_redis_unavailable(db_session_factory):
    class BrokenRedis:
        async def ping(self):
            raise RuntimeError("redis connection lost")

    async def override_db():
        async with db_session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_redis] = lambda: BrokenRedis()
    try:
        with TestClient(app) as client:
            r = client.get("/health")
        assert r.status_code == 503
        assert r.json() == {"status": "error", "database": "ok", "redis": "unavailable"}
    finally:
        app.dependency_overrides.clear()


def test_health_both_unavailable():
    class BrokenSession:
        async def execute(self, *args, **kwargs):
            raise RuntimeError("db connection lost")

    class BrokenRedis:
        async def ping(self):
            raise RuntimeError("redis connection lost")

    async def override_broken_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = override_broken_db
    app.dependency_overrides[get_redis] = lambda: BrokenRedis()
    try:
        with TestClient(app) as client:
            r = client.get("/health")
        assert r.status_code == 503
        assert r.json() == {"status": "error", "database": "unavailable", "redis": "unavailable"}
    finally:
        app.dependency_overrides.clear()
