import base64
from datetime import datetime, timedelta, timezone
import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import models
from app.database import get_db
from app.dependencies import get_current_user
from app.schemas import (
    ProgressLogCreate,
    ProgressLogCursorPage,
    ProgressLogOut,
    ProgressLogUpdate,
    ProgressStage,
    ProjectCreate,
    ProjectOut,
    ProjectPage,
    ProjectStatus,
    ProjectSummary,
    ProjectUpdate,
)

router = APIRouter(prefix="/projects", tags=["projects"])

PROJECT_SORT_COLUMNS = {
    "updated_at": models.Project.updated_at,
    "created_at": models.Project.created_at,
    "name": models.Project.name,
    "id": models.Project.id,
}

ProjectSortKey = Literal[
    "updated_at",
    "-updated_at",
    "created_at",
    "-created_at",
    "name",
    "-name",
    "id",
    "-id",
]


def _encode_cursor(created_at: datetime, row_id: int) -> str:
    raw = json.dumps({"created_at": created_at.isoformat(), "id": row_id}).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_cursor(cursor: str) -> tuple[datetime, int]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii"))
        data = json.loads(raw.decode("utf-8"))
        return datetime.fromisoformat(data["created_at"]), int(data["id"])
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid cursor") from None


async def _get_owned_project(db: AsyncSession, project_id: int, owner_id: int) -> models.Project:
    project = await db.get(models.Project, project_id)
    if not project or project.owner_id != owner_id:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


async def _attach_project_stats(
    db: AsyncSession, projects: list[models.Project], owner_id: int
) -> list[ProjectOut]:
    """批量聚合每个项目的最新进度、日志数、关联 Todo 完成数，避免 N+1 查询。"""
    if not projects:
        return []

    project_ids = [p.id for p in projects]

    # 1) 每个项目的进度日志总数
    log_count_rows = (
        await db.execute(
            select(models.ProgressLog.project_id, func.count(models.ProgressLog.id))
            .where(models.ProgressLog.project_id.in_(project_ids))
            .group_by(models.ProgressLog.project_id)
        )
    ).all()
    log_counts = {pid: int(cnt) for pid, cnt in log_count_rows}

    # 2) 每个项目的最新一条进度百分比（窗口函数同时兼容 SQLite 3.25+ 与 PostgreSQL 16）
    ranked = (
        select(
            models.ProgressLog.project_id.label("project_id"),
            models.ProgressLog.progress_percent.label("progress_percent"),
            func.row_number()
            .over(
                partition_by=models.ProgressLog.project_id,
                order_by=(models.ProgressLog.created_at.desc(), models.ProgressLog.id.desc()),
            )
            .label("rn"),
        )
        .where(models.ProgressLog.project_id.in_(project_ids))
        .subquery()
    )
    latest_rows = (
        await db.execute(
            select(ranked.c.project_id, ranked.c.progress_percent).where(ranked.c.rn == 1)
        )
    ).all()
    latest_progress_map = {int(pid): int(pct) for pid, pct in latest_rows}

    # 3) 每个项目关联 Todo 的总数与已完成数
    todo_rows = (
        await db.execute(
            select(
                models.Todo.project_id,
                func.count(models.Todo.id),
                func.coalesce(func.sum(case((models.Todo.done.is_(True), 1), else_=0)), 0),
            )
            .where(models.Todo.owner_id == owner_id, models.Todo.project_id.in_(project_ids))
            .group_by(models.Todo.project_id)
        )
    ).all()
    todo_stats = {int(pid): (int(total), int(done_cnt)) for pid, total, done_cnt in todo_rows if pid is not None}

    result: list[ProjectOut] = []
    for p in projects:
        todo_total, todo_done = todo_stats.get(p.id, (0, 0))
        out = ProjectOut.model_validate(p)
        result.append(
            out.model_copy(
                update={
                    "latest_progress": latest_progress_map.get(p.id, 100 if p.status == "completed" else 0),
                    "log_count": log_counts.get(p.id, 0),
                    "todo_total": todo_total,
                    "todo_done": todo_done,
                }
            )
        )
    return result


@router.get("/summary", response_model=ProjectSummary)
async def get_project_summary(
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    proj_row = (
        await db.execute(
            select(
                func.count(models.Project.id),
                func.coalesce(func.sum(case((models.Project.status == "active", 1), else_=0)), 0),
                func.coalesce(func.sum(case((models.Project.status == "completed", 1), else_=0)), 0),
            ).where(models.Project.owner_id == current_user.id)
        )
    ).one()

    since = datetime.now(timezone.utc) - timedelta(days=7)
    logs_last_7_days = (
        await db.scalar(
            select(func.count(models.ProgressLog.id)).where(
                models.ProgressLog.owner_id == current_user.id,
                models.ProgressLog.created_at >= since,
            )
        )
    ) or 0

    todo_row = (
        await db.execute(
            select(
                func.count(models.Todo.id),
                func.coalesce(func.sum(case((models.Todo.done.is_(True), 1), else_=0)), 0),
            ).where(models.Todo.owner_id == current_user.id)
        )
    ).one()

    return ProjectSummary(
        total_projects=int(proj_row[0]),
        active_projects=int(proj_row[1]),
        completed_projects=int(proj_row[2]),
        logs_last_7_days=int(logs_last_7_days),
        todo_total=int(todo_row[0]),
        todo_done=int(todo_row[1]),
    )


@router.post("", response_model=ProjectOut, status_code=201)
async def create_project(
    body: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = models.Project(
        owner_id=current_user.id,
        name=body.name,
        description=body.description,
        status=body.status,
        repo_url=body.repo_url,
        target_date=body.target_date,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return (await _attach_project_stats(db, [project], current_user.id))[0]


@router.get("", response_model=ProjectPage)
async def list_projects(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status: ProjectStatus | None = Query(None),
    q: str | None = Query(None, max_length=100),
    sort: ProjectSortKey = Query("-updated_at"),
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    conditions = [models.Project.owner_id == current_user.id]
    if status is not None:
        conditions.append(models.Project.status == status)
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(
                models.Project.name.ilike(pattern),
                models.Project.description.ilike(pattern),
            )
        )

    total = (
        await db.scalar(select(func.count()).select_from(models.Project).where(*conditions))
    ) or 0

    desc = sort.startswith("-")
    field = sort.removeprefix("-")
    column = PROJECT_SORT_COLUMNS[field]
    order_clause = column.desc() if desc else column.asc()

    stmt = (
        select(models.Project)
        .where(*conditions)
        .order_by(order_clause, models.Project.id.desc())
        .offset(offset)
        .limit(limit)
    )
    rows = list((await db.scalars(stmt)).all())
    items = await _attach_project_stats(db, rows, current_user.id)
    return ProjectPage(items=items, total=total, limit=limit, offset=offset)


@router.get("/{project_id}", response_model=ProjectOut)
async def get_project(
    project_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    return (await _attach_project_stats(db, [project], current_user.id))[0]


@router.put("/{project_id}", response_model=ProjectOut)
async def update_project(
    project_id: int,
    body: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(project, key, value)
    project.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(project)
    return (await _attach_project_stats(db, [project], current_user.id))[0]


@router.delete("/{project_id}", status_code=204)
async def delete_project(
    project_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    await db.delete(project)
    await db.commit()
    return


@router.post("/{project_id}/logs", response_model=ProgressLogOut, status_code=201)
async def create_progress_log(
    project_id: int,
    body: ProgressLogCreate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    now = datetime.now(timezone.utc)
    log = models.ProgressLog(
        project_id=project.id,
        owner_id=current_user.id,
        title=body.title,
        content=body.content,
        stage=body.stage,
        progress_percent=body.progress_percent,
    )
    project.updated_at = now
    db.add(log)
    await db.commit()
    await db.refresh(log)
    return log


@router.get("/{project_id}/logs", response_model=ProgressLogCursorPage)
async def list_progress_logs(
    project_id: int,
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None),
    stage: ProgressStage | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    await _get_owned_project(db, project_id, current_user.id)
    conditions = [models.ProgressLog.project_id == project_id]
    if stage is not None:
        conditions.append(models.ProgressLog.stage == stage)

    if cursor is not None:
        cursor_dt, cursor_id = _decode_cursor(cursor)
        conditions.append(
            or_(
                models.ProgressLog.created_at < cursor_dt,
                and_(models.ProgressLog.created_at == cursor_dt, models.ProgressLog.id < cursor_id),
            )
        )

    stmt = (
        select(models.ProgressLog)
        .where(*conditions)
        .order_by(models.ProgressLog.created_at.desc(), models.ProgressLog.id.desc())
        .limit(limit + 1)
    )
    rows = list((await db.scalars(stmt)).all())
    has_more = len(rows) > limit
    items = rows[:limit]
    next_cursor = _encode_cursor(items[-1].created_at, items[-1].id) if has_more else None
    return ProgressLogCursorPage(
        items=[ProgressLogOut.model_validate(item) for item in items],
        next_cursor=next_cursor,
        has_more=has_more,
        limit=limit,
    )


@router.put("/{project_id}/logs/{log_id}", response_model=ProgressLogOut)
async def update_progress_log(
    project_id: int,
    log_id: int,
    body: ProgressLogUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    log = await db.get(models.ProgressLog, log_id)
    if not log or log.project_id != project.id or log.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Progress log not found")

    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(log, key, value)
    now = datetime.now(timezone.utc)
    log.updated_at = now
    project.updated_at = now
    await db.commit()
    await db.refresh(log)
    return log


@router.delete("/{project_id}/logs/{log_id}", status_code=204)
async def delete_progress_log(
    project_id: int,
    log_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = await _get_owned_project(db, project_id, current_user.id)
    log = await db.get(models.ProgressLog, log_id)
    if not log or log.project_id != project.id or log.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Progress log not found")

    await db.delete(log)
    project.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return
