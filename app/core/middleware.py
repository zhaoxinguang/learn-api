import logging
import re
import time
from uuid import uuid4

from fastapi import Request

from app.core.logging import reset_request_id, set_request_id

logger = logging.getLogger("todo-api")

REQUEST_ID_HEADER = "X-Request-ID"
_VALID_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,128}$")


def resolve_request_id(header_value: str | None) -> str:
    """复用上游（如 Nginx）传入的合法 X-Request-ID，否则生成新的 32 位 hex ID。"""
    if header_value:
        candidate = header_value.strip()
        if _VALID_REQUEST_ID_RE.fullmatch(candidate):
            return candidate
    return uuid4().hex


async def log_requests(request: Request, call_next):
    request_id = resolve_request_id(request.headers.get(REQUEST_ID_HEADER))
    request.state.request_id = request_id
    token = set_request_id(request_id)

    start = time.perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        response.headers[REQUEST_ID_HEADER] = request_id
        return response
    finally:
        cost = round((time.perf_counter() - start) * 1000, 1)
        client_ip = request.client.host if request.client else "-"
        logger.info(
            "%s %s %s -> %s (%.1f ms)",
            client_ip,
            request.method,
            request.url.path,
            status,
            cost,
            extra={
                "client_ip": client_ip,
                "method": request.method,
                "path": request.url.path,
                "status_code": status,
                "duration_ms": cost,
            },
        )
        reset_request_id(token)