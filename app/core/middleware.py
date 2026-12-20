import time
import logging

from fastapi import Request

logger = logging.getLogger("todo-api")


async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        cost = (time.perf_counter() - start) * 1000
        client_ip = request.client.host if request.client else "-"
        logger.info("%s %s %s -> %s (%.1f ms)", client_ip, request.method, request.url.path, status, cost)