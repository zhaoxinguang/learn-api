import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.redis import get_redis
from app.database import Base, get_db, sqlite_pragmas   # sqlite_pragmas 见第 6 步
from main import app


class FakeRedis:
    """内存版 Redis 替身，让单测不依赖外部 Redis 服务。"""

    def __init__(self):
        self._store: dict[str, str] = {}
        self._ttls: dict[str, int] = {}

    def set(self, key: str, value: str, ex: int | None = None):
        self._store[key] = value
        if ex is not None:
            self._ttls[key] = ex
        else:
            self._ttls.pop(key, None)
        return True

    def get(self, key: str) -> str | None:
        return self._store.get(key)

    def getdel(self, key: str) -> str | None:
        self._ttls.pop(key, None)
        return self._store.pop(key, None)

    def exists(self, key: str) -> int:
        return 1 if key in self._store else 0

    def delete(self, key: str) -> int:
        self._ttls.pop(key, None)
        return 1 if self._store.pop(key, None) is not None else 0

    def incr(self, key: str) -> int:
        val = int(self._store.get(key, "0")) + 1
        self._store[key] = str(val)
        return val

    def expire(self, key: str, seconds: int) -> bool:
        if key not in self._store:
            return False
        self._ttls[key] = seconds
        return True

    def ttl(self, key: str) -> int:
        if key not in self._store:
            return -2
        return self._ttls.get(key, -1)

    def ping(self) -> bool:
        return True

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
event.listen(engine, "connect", sqlite_pragmas)


@pytest.fixture(autouse=True)
def _fresh_schema():
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def fake_redis():
    return FakeRedis()


@pytest.fixture
def client(db, fake_redis):
    def override_get_db():
        yield db

    def override_get_redis():
        return fake_redis

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_redis] = override_get_redis
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def alice(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    r = client.post("/users/login", data={"username": "alice", "password": "secret123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}