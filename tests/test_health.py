from fastapi.testclient import TestClient

from app.database import get_db
from main import app


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "ok"}


def test_health_db_unavailable():
    class BrokenSession:
        def execute(self, *args, **kwargs):
            raise RuntimeError("db connection lost")

    def override_broken_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = override_broken_db
    try:
        with TestClient(app) as client:
            r = client.get("/health")
        assert r.status_code == 503
        assert r.json() == {"status": "error", "database": "unavailable"}
    finally:
        app.dependency_overrides.clear()
