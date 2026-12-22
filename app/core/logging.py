from contextvars import ContextVar, Token
from datetime import datetime, timezone
import json
import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path
import sys
from typing import Literal

request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")

_EXTRA_FIELDS = ("client_ip", "method", "path", "status_code", "duration_ms")
_BASE_RECORD_FACTORY = logging.getLogRecordFactory()


def get_request_id() -> str:
    return request_id_ctx.get()


def set_request_id(request_id: str) -> Token[str]:
    return request_id_ctx.set(request_id)


def reset_request_id(token: Token[str]) -> None:
    request_id_ctx.reset(token)


def _record_factory(*args, **kwargs) -> logging.LogRecord:
    record = _BASE_RECORD_FACTORY(*args, **kwargs)
    record.request_id = request_id_ctx.get()
    return record


class RequestIdFilter(logging.Filter):
    """兜底确保任意日志记录都带有 request_id 属性。"""

    def filter(self, record: logging.LogRecord) -> bool:
        if not getattr(record, "request_id", None):
            record.request_id = request_id_ctx.get()
        return True


class JsonFormatter(logging.Formatter):
    """输出单行 JSON 结构化日志，方便容器收集与按 request_id 检索。"""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": getattr(record, "request_id", request_id_ctx.get()),
            "message": record.getMessage(),
        }
        for field in _EXTRA_FIELDS:
            value = getattr(record, field, None)
            if value is not None:
                payload[field] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def setup_logging(
    log_level: str = "INFO",
    log_format: Literal["json", "text"] = "json",
    log_to_file: bool = False,
    log_dir: Path | None = None,
) -> None:
    logging.setLogRecordFactory(_record_factory)

    formatter: logging.Formatter
    if log_format.lower() == "json":
        formatter = JsonFormatter()
    else:
        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] [%(request_id)s] %(name)s: %(message)s"
        )

    request_id_filter = RequestIdFilter()

    stream_handler = logging.StreamHandler(sys.stdout)
    stream_handler.setFormatter(formatter)
    stream_handler.addFilter(request_id_filter)
    handlers: list[logging.Handler] = [stream_handler]

    if log_to_file and log_dir is not None:
        log_dir.mkdir(exist_ok=True)
        file_handler = RotatingFileHandler(
            log_dir / "app.log",
            maxBytes=10 * 1024 * 1024,
            backupCount=5,
            encoding="utf-8",
        )
        file_handler.setFormatter(formatter)
        file_handler.addFilter(request_id_filter)
        handlers.append(file_handler)

    logging.basicConfig(
        level=log_level.upper(),
        handlers=handlers,
        force=True,
    )
