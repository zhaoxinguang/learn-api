from pathlib import Path
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]   # 项目根目录


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Todo API"
    secret_key: str                                   # 没有默认值 = 缺了就直接启动失败
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    database_url: str = f"sqlite:///{(BASE_DIR / 'todo.db').as_posix()}"
    db_pool_size: int = 10
    db_max_overflow: int = 10
    redis_url: str = "redis://localhost:6379/0"
    log_level: str = "INFO"
    log_format: Literal["json", "text"] = "json"
    log_to_file: bool = False

    # 安全与可观测性配置
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    enable_docs: bool = True
    enable_metrics: bool = True
    rate_limit_enabled: bool = True
    auth_rate_limit_requests: int = 10
    auth_rate_limit_window_seconds: int = 60
    login_fail_max_attempts: int = 5
    login_lockout_seconds: int = 300

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

settings = Settings()  # type: ignore[call-arg]  # 值由 .env 在运行时注入