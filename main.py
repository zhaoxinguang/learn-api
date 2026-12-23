from contextlib import asynccontextmanager
import logging
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import redis.asyncio as aioredis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.exceptions import (
    get_request_id_from_request,
    http_exception_handler,
    validation_exception_handler,
)
from app.core.logging import reset_request_id, set_request_id, setup_logging
from app.core.metrics import setup_metrics
from app.core.middleware import REQUEST_ID_HEADER, log_requests
from app.core.redis import get_redis, redis_client
from app.database import engine, get_db
from app.routers import projects, todos, users

LOG_DIR = Path(__file__).resolve().parent / "logs"

setup_logging(
    log_level=settings.log_level,
    log_format=settings.log_format,
    log_to_file=settings.log_to_file,
    log_dir=LOG_DIR,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await engine.dispose()
    await redis_client.aclose()


app = FastAPI(
    title=settings.app_name,
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
    swagger_ui_parameters={"persistAuthorization": True},
    lifespan=lifespan,
)

# 中间件
app.middleware("http")(log_requests)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[REQUEST_ID_HEADER],
)

# 异常处理
app.add_exception_handler(StarletteHTTPException, http_exception_handler)  # type: ignore[arg-type]
app.add_exception_handler(RequestValidationError, validation_exception_handler)  # type: ignore[arg-type]

logger = logging.getLogger("todo-api")


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    request_id = get_request_id_from_request(request)
    token = set_request_id(request_id)
    try:
        logger.exception("Unhandled error: %s %s", request.method, request.url.path)
    finally:
        reset_request_id(token)
    return JSONResponse(
        status_code=500,
        content={
            "code": 500,
            "message": "Internal Server Error",
            "path": request.url.path,
            "request_id": request_id,
        },
        headers={REQUEST_ID_HEADER: request_id},
    )


# 路由
app.include_router(users.router)
app.include_router(todos.router)
app.include_router(projects.router)

if settings.enable_metrics:
    setup_metrics(app)


@app.get("/")
async def root():
    return {"message": "Todo API is running"}


@app.get("/health/live", tags=["health"])
async def health_live():
    return {"status": "ok"}


@app.get("/health", tags=["health"])
async def health(
    db: AsyncSession = Depends(get_db),
    r: aioredis.Redis = Depends(get_redis),
):
    db_status = "ok"
    redis_status = "ok"

    try:
        await db.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Health check failed: database unreachable")
        db_status = "unavailable"

    try:
        if not await r.ping():
            raise RuntimeError("redis ping returned falsy")
    except Exception:
        logger.exception("Health check failed: redis unreachable")
        redis_status = "unavailable"

    if db_status != "ok" or redis_status != "ok":
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "database": db_status,
                "redis": redis_status,
            },
        )
    return {"status": "ok", "database": "ok", "redis": "ok"}
