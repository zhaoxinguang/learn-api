from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

ProjectStatus = Literal["planning", "active", "paused", "completed", "archived"]
ProgressStage = Literal["design", "dev", "test", "deploy", "review"]


def _validate_optional_http_url(v: str | None) -> str | None:
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if not (v.startswith("http://") or v.startswith("https://")):
        raise ValueError("repo_url 必须以 http:// 或 https:// 开头")
    return v


class TodoCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    done: bool = False
    project_id: int | None = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("title 不能为空白")
        return v


class TodoUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=100)
    done: bool | None = None
    project_id: int | None = None

    @field_validator("title")
    @classmethod
    def title_not_null_or_blank(cls, v: str | None) -> str:
        if v is None:
            raise ValueError("title 不能为 null")
        v = v.strip()
        if not v:
            raise ValueError("title 不能为空白")
        return v

    @field_validator("done")
    @classmethod
    def done_not_null(cls, v: bool | None) -> bool:
        if v is None:
            raise ValueError("done 不能为 null")
        return v


class TodoOut(BaseModel):
    id: int
    title: str
    done: bool
    project_id: int | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TodoPage(BaseModel):
    items: list[TodoOut]
    total: int
    limit: int
    offset: int


class TodoCursorPage(BaseModel):
    items: list[TodoOut]
    next_cursor: str | None
    has_more: bool
    limit: int


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)
    status: ProjectStatus = "active"
    repo_url: str | None = Field(default=None, max_length=255)
    target_date: date | None = None

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name 不能为空白")
        return v

    @field_validator("repo_url")
    @classmethod
    def valid_repo_url(cls, v: str | None) -> str | None:
        return _validate_optional_http_url(v)


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    status: ProjectStatus | None = None
    repo_url: str | None = Field(default=None, max_length=255)
    target_date: date | None = None

    @field_validator("name")
    @classmethod
    def name_not_null_or_blank(cls, v: str | None) -> str:
        if v is None:
            raise ValueError("name 不能为 null")
        v = v.strip()
        if not v:
            raise ValueError("name 不能为空白")
        return v

    @field_validator("description")
    @classmethod
    def description_not_null(cls, v: str | None) -> str:
        if v is None:
            raise ValueError("description 不能为 null")
        return v

    @field_validator("status")
    @classmethod
    def status_not_null(cls, v: ProjectStatus | None) -> ProjectStatus:
        if v is None:
            raise ValueError("status 不能为 null")
        return v

    @field_validator("repo_url")
    @classmethod
    def valid_repo_url(cls, v: str | None) -> str | None:
        return _validate_optional_http_url(v)


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    status: str
    repo_url: str | None
    target_date: date | None
    latest_progress: int = 0
    log_count: int = 0
    todo_total: int = 0
    todo_done: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProjectPage(BaseModel):
    items: list[ProjectOut]
    total: int
    limit: int
    offset: int


class ProjectSummary(BaseModel):
    total_projects: int
    active_projects: int
    completed_projects: int
    logs_last_7_days: int
    todo_total: int
    todo_done: int


class ProgressLogCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    content: str = Field(default="", max_length=10000)
    stage: ProgressStage = "dev"
    progress_percent: int = Field(default=0, ge=0, le=100)

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("title 不能为空白")
        return v


class ProgressLogUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    content: str | None = Field(default=None, max_length=10000)
    stage: ProgressStage | None = None
    progress_percent: int | None = Field(default=None, ge=0, le=100)

    @field_validator("title")
    @classmethod
    def title_not_null_or_blank(cls, v: str | None) -> str:
        if v is None:
            raise ValueError("title 不能为 null")
        v = v.strip()
        if not v:
            raise ValueError("title 不能为空白")
        return v

    @field_validator("content")
    @classmethod
    def content_not_null(cls, v: str | None) -> str:
        if v is None:
            raise ValueError("content 不能为 null")
        return v

    @field_validator("stage")
    @classmethod
    def stage_not_null(cls, v: ProgressStage | None) -> ProgressStage:
        if v is None:
            raise ValueError("stage 不能为 null")
        return v

    @field_validator("progress_percent")
    @classmethod
    def progress_not_null(cls, v: int | None) -> int:
        if v is None:
            raise ValueError("progress_percent 不能为 null")
        return v


class ProgressLogOut(BaseModel):
    id: int
    project_id: int
    title: str
    content: str
    stage: str
    progress_percent: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProgressLogCursorPage(BaseModel):
    items: list[ProgressLogOut]
    next_cursor: str | None
    has_more: bool
    limit: int


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=128)   # 限制长度，避免超长输入


class UserOut(BaseModel):
    id: int
    username: str

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str | None = None
