import json
import logging

from fastapi.testclient import TestClient

from app.core.logging import JsonFormatter, get_request_id
from app.core.middleware import REQUEST_ID_HEADER
from main import app


def test_request_id_generated_and_returned(client):
    r = client.get("/health/live")
    assert r.status_code == 200
    request_id = r.headers.get(REQUEST_ID_HEADER)
    assert request_id
    assert len(request_id) == 32
    # 请求结束后上下文已重置，不会泄漏给后续代码
    assert get_request_id() == "-"


def test_request_id_propagated_from_header(client):
    incoming = "nginx-req-2026-abc123"
    r = client.get("/health/live", headers={REQUEST_ID_HEADER: incoming})
    assert r.status_code == 200
    assert r.headers.get(REQUEST_ID_HEADER) == incoming


def test_invalid_request_id_header_is_replaced(client):
    bad_id = "bad id with spaces"
    r = client.get("/health/live", headers={REQUEST_ID_HEADER: bad_id})
    assert r.status_code == 200
    returned = r.headers.get(REQUEST_ID_HEADER)
    assert returned
    assert returned != bad_id
    assert len(returned) == 32


def test_error_responses_include_matching_request_id(client):
    # 401 HTTPException
    req_401 = "trace-http-401"
    r_401 = client.get("/todos", headers={REQUEST_ID_HEADER: req_401})
    assert r_401.status_code == 401
    assert r_401.headers.get(REQUEST_ID_HEADER) == req_401
    assert r_401.json()["request_id"] == req_401

    # 422 RequestValidationError
    req_422 = "trace-validation-422"
    r_422 = client.post(
        "/users/register",
        json={"username": "ab", "password": "1"},
        headers={REQUEST_ID_HEADER: req_422},
    )
    assert r_422.status_code == 422
    assert r_422.headers.get(REQUEST_ID_HEADER) == req_422
    assert r_422.json()["request_id"] == req_422


def test_unhandled_500_includes_request_id(caplog):
    @app.get("/_test-boom-500", include_in_schema=False)
    def _boom():
        raise RuntimeError("boom")

    req_500 = "trace-unhandled-500"
    try:
        with caplog.at_level(logging.ERROR, logger="todo-api"):
            with TestClient(app, raise_server_exceptions=False) as c:
                r = c.get("/_test-boom-500", headers={REQUEST_ID_HEADER: req_500})
        assert r.status_code == 500
        assert r.headers.get(REQUEST_ID_HEADER) == req_500
        body = r.json()
        assert body["code"] == 500
        assert body["request_id"] == req_500

        err_records = [rec for rec in caplog.records if rec.levelno == logging.ERROR and rec.name == "todo-api"]
        assert err_records
        parsed_err = json.loads(JsonFormatter().format(err_records[-1]))
        assert parsed_err["request_id"] == req_500
        assert "RuntimeError: boom" in parsed_err["exception"]
    finally:
        app.router.routes = [
            route for route in app.router.routes if getattr(route, "path", None) != "/_test-boom-500"
        ]


def test_json_formatter_outputs_structured_log_with_request_id(client, caplog):
    req_id = "trace-json-log-001"
    with caplog.at_level(logging.INFO, logger="todo-api"):
        r = client.get("/health/live", headers={REQUEST_ID_HEADER: req_id})
    assert r.status_code == 200

    access_records = [
        rec for rec in caplog.records if rec.name == "todo-api" and getattr(rec, "path", None) == "/health/live"
    ]
    assert access_records
    record = access_records[-1]

    # LogRecord 创建时已自动注入 request_id，经 JsonFormatter 序列化为单行合法 JSON
    formatted = JsonFormatter().format(record)
    parsed = json.loads(formatted)

    assert parsed["level"] == "INFO"
    assert parsed["logger"] == "todo-api"
    assert parsed["request_id"] == req_id
    assert parsed["method"] == "GET"
    assert parsed["path"] == "/health/live"
    assert parsed["status_code"] == 200
    assert isinstance(parsed["duration_ms"], (int, float))
    assert "timestamp" in parsed


def test_metrics_endpoint_exposes_http_metrics(client):
    assert client.get("/").status_code == 200

    r = client.get("/metrics")
    assert r.status_code == 200
    body = r.text
    assert "http_requests_total" in body
    assert "http_request_duration_seconds_bucket" in body
    assert "http_requests_inprogress" in body


def test_db_pool_collector_reports_queue_pool_metrics(monkeypatch):
    import sqlite3
    from types import SimpleNamespace

    from sqlalchemy.pool import QueuePool

    from app.core import metrics as metrics_module

    pool = QueuePool(creator=lambda: sqlite3.connect(":memory:"), pool_size=5, max_overflow=2)
    try:
        monkeypatch.setattr(metrics_module, "engine", SimpleNamespace(pool=pool))
        families = {m.name: m.samples[0].value for m in metrics_module.DBPoolCollector().collect()}
        assert families["db_pool_size"] == 5.0
        assert families["db_pool_checked_out"] == 0.0
        assert families["db_pool_checked_in"] >= 0.0
        assert "db_pool_overflow" in families
    finally:
        pool.dispose()
