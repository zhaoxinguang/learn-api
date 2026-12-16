from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.core.config import settings

is_sqlite = settings.database_url.startswith("sqlite")

engine_kwargs: dict = {
    "pool_pre_ping": True,   # 每次取连接前探测是否存活，避免数据库重启后拿到死连接
    "pool_size": 20,         # 平时保持 20 个连接
    "max_overflow": 30,      # 高峰期允许额外开出 30 个（最多 50 个）
    "pool_timeout": 10,      # 拿不到连接最多等 10 秒
    "pool_recycle": 1800,    # 连接 30 分钟回收一次
}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(settings.database_url, **engine_kwargs)

def sqlite_pragmas(dbapi_connection, connection_record):
    cur = dbapi_connection.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.close()

if is_sqlite:
    event.listen(engine, "connect", sqlite_pragmas)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()