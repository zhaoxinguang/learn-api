from fastapi import FastAPI
from prometheus_client import Gauge
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import event
from sqlalchemy.pool import QueuePool

from app.database import engine

# 使用 multiprocess_mode="livesum"，在 Uvicorn 多 Worker（PROMETHEUS_MULTIPROC_DIR）下自动跨进程汇总
DB_POOL_SIZE = Gauge(
    "db_pool_size",
    "Configured SQLAlchemy connection pool size",
    multiprocess_mode="livesum",
)
DB_POOL_CHECKED_OUT = Gauge(
    "db_pool_checked_out",
    "SQLAlchemy connections currently checked out",
    multiprocess_mode="livesum",
)
DB_POOL_CHECKED_IN = Gauge(
    "db_pool_checked_in",
    "SQLAlchemy idle connections currently checked in",
    multiprocess_mode="livesum",
)
DB_POOL_OVERFLOW = Gauge(
    "db_pool_overflow",
    "SQLAlchemy current overflow connections",
    multiprocess_mode="livesum",
)

_pool_listeners_registered = False


def update_db_pool_metrics(pool: object | None = None) -> bool:
    """刷新当前 Worker 的 SQLAlchemy QueuePool 连接池指标；非 QueuePool（如 SQLite）返回 False。"""
    target_pool = pool if pool is not None else engine.sync_engine.pool
    if not isinstance(target_pool, QueuePool):
        return False

    DB_POOL_SIZE.set(float(target_pool.size()))
    DB_POOL_CHECKED_OUT.set(float(target_pool.checkedout()))
    DB_POOL_CHECKED_IN.set(float(target_pool.checkedin()))
    DB_POOL_OVERFLOW.set(float(target_pool.overflow()))
    return True


def _register_pool_listeners() -> None:
    global _pool_listeners_registered
    if _pool_listeners_registered:
        return

    sync_engine = engine.sync_engine
    if isinstance(sync_engine.pool, QueuePool):
        update_db_pool_metrics(sync_engine.pool)

        def _on_pool_change(*_args, **_kwargs) -> None:
            update_db_pool_metrics(sync_engine.pool)

        event.listen(sync_engine, "connect", _on_pool_change)
        event.listen(sync_engine, "checkout", _on_pool_change)
        event.listen(sync_engine, "checkin", _on_pool_change)

    _pool_listeners_registered = True


def setup_metrics(app: FastAPI) -> None:
    _register_pool_listeners()

    Instrumentator(
        should_group_status_codes=False,
        should_ignore_untemplated=True,
        should_instrument_requests_inprogress=True,
        excluded_handlers=["/metrics", "/health/live"],
        inprogress_name="http_requests_inprogress",
        inprogress_labels=True,
    ).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
