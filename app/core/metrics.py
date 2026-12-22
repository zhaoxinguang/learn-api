from collections.abc import Iterable

from fastapi import FastAPI
from prometheus_client import REGISTRY
from prometheus_client.core import GaugeMetricFamily
from prometheus_client.registry import Collector
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy.pool import QueuePool

from app.database import engine


class DBPoolCollector(Collector):
    """按需采集 SQLAlchemy QueuePool 连接池状态指标。"""

    def collect(self) -> Iterable[GaugeMetricFamily]:
        pool = engine.pool
        if not isinstance(pool, QueuePool):
            return

        yield GaugeMetricFamily(
            "db_pool_size",
            "Configured SQLAlchemy connection pool size",
            value=float(pool.size()),
        )
        yield GaugeMetricFamily(
            "db_pool_checked_out",
            "SQLAlchemy connections currently checked out",
            value=float(pool.checkedout()),
        )
        yield GaugeMetricFamily(
            "db_pool_checked_in",
            "SQLAlchemy idle connections currently checked in",
            value=float(pool.checkedin()),
        )
        yield GaugeMetricFamily(
            "db_pool_overflow",
            "SQLAlchemy current overflow connections",
            value=float(pool.overflow()),
        )


_pool_collector_registered = False


def setup_metrics(app: FastAPI) -> None:
    global _pool_collector_registered
    if not _pool_collector_registered:
        REGISTRY.register(DBPoolCollector())
        _pool_collector_registered = True

    Instrumentator(
        should_group_status_codes=False,
        should_ignore_untemplated=True,
        should_instrument_requests_inprogress=True,
        excluded_handlers=["/metrics", "/health/live"],
        inprogress_name="http_requests_inprogress",
        inprogress_labels=True,
    ).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
