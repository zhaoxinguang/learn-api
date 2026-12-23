from collections.abc import AsyncGenerator

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings


def to_async_database_url(url: str) -> str:
    """将默认 sqlite:// URL 转为异步 sqlite+aiosqlite://；postgresql+psycopg:// 原生支持异步。"""
    if url.startswith("sqlite://") and not url.startswith("sqlite+aiosqlite://"):
        return url.replace("sqlite://", "sqlite+aiosqlite://", 1)
    return url


async_database_url = to_async_database_url(settings.database_url)
is_sqlite = async_database_url.startswith("sqlite")

engine_kwargs: dict[str, object] = {}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    engine_kwargs.update(
        {
            "pool_pre_ping": True,   # 每次取连接前探测是否存活，避免数据库重启后拿到死连接
            "pool_size": settings.db_pool_size,
            "max_overflow": settings.db_max_overflow,
            "pool_timeout": 10,      # 拿不到连接最多等 10 秒
            "pool_recycle": 1800,    # 连接 30 分钟回收一次
        }
    )

engine = create_async_engine(async_database_url, **engine_kwargs)


def sqlite_pragmas(dbapi_connection, connection_record) -> None:
    cur = dbapi_connection.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.close()


if is_sqlite:
    event.listen(engine.sync_engine, "connect", sqlite_pragmas)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as db:
        yield db
