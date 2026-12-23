import base64
from datetime import datetime
import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import models
from app.database import get_db
from app.dependencies import get_current_user
from app.schemas import TodoCreate, TodoCursorPage, TodoOut, TodoPage, TodoUpdate

router = APIRouter(prefix="/todos", tags=["todos"])

SORT_COLUMNS = {
    "created_at": models.Todo.created_at,
    "id": models.Todo.id,
    "title": models.Todo.title,
}

SortKey = Literal["created_at", "-created_at", "id", "-id", "title", "-title"]


def _encode_cursor(created_at: datetime, todo_id: int) -> str:
    raw = json.dumps({"created_at": created_at.isoformat(), "id": todo_id}).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_cursor(cursor: str) -> tuple[datetime, int]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii"))
        data = json.loads(raw.decode("utf-8"))
        return datetime.fromisoformat(data["created_at"]), int(data["id"])
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid cursor") from None


async def _ensure_project_owned(db: AsyncSession, project_id: int, owner_id: int) -> None:
    project = await db.get(models.Project, project_id)
    if not project or project.owner_id != owner_id:
        raise HTTPException(status_code=404, detail="Project not found")


@router.post("", response_model=TodoOut, status_code=201)
async def create_todo(
    todo: TodoCreate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if todo.project_id is not None:
        await _ensure_project_owned(db, todo.project_id, current_user.id)

    item = models.Todo(
        title=todo.title,
        done=todo.done,
        owner_id=current_user.id,
        project_id=todo.project_id,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


@router.get("", response_model=TodoPage)
async def list_todos(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    done: bool | None = Query(None),
    project_id: int | None = Query(None),
    sort: SortKey = Query("-created_at"),
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    conditions = [models.Todo.owner_id == current_user.id]
    if done is not None:
        conditions.append(models.Todo.done == done)
    if project_id is not None:
        conditions.append(models.Todo.project_id == project_id)

    total = (
        await db.scalar(select(func.count()).select_from(models.Todo).where(*conditions))
    ) or 0

    desc = sort.startswith("-")
    field = sort.removeprefix("-")
    column = SORT_COLUMNS[field]
    order_clause = column.desc() if desc else column.asc()

    stmt = (
        select(models.Todo)
        .where(*conditions)
        .order_by(order_clause, models.Todo.id.asc())
        .offset(offset)
        .limit(limit)
    )
    items = list((await db.scalars(stmt)).all())

    return TodoPage(
        items=[TodoOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/cursor", response_model=TodoCursorPage)
async def list_todos_cursor(
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None),
    done: bool | None = Query(None),
    project_id: int | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    conditions = [models.Todo.owner_id == current_user.id]
    if done is not None:
        conditions.append(models.Todo.done == done)
    if project_id is not None:
        conditions.append(models.Todo.project_id == project_id)

    if cursor is not None:
        cursor_dt, cursor_id = _decode_cursor(cursor)
        conditions.append(
            or_(
                models.Todo.created_at < cursor_dt,
                and_(models.Todo.created_at == cursor_dt, models.Todo.id < cursor_id),
            )
        )

    stmt = (
        select(models.Todo)
        .where(*conditions)
        .order_by(models.Todo.created_at.desc(), models.Todo.id.desc())
        .limit(limit + 1)
    )
    rows = list((await db.scalars(stmt)).all())

    has_more = len(rows) > limit
    items = rows[:limit]
    next_cursor = _encode_cursor(items[-1].created_at, items[-1].id) if has_more else None
    return TodoCursorPage(
        items=[TodoOut.model_validate(item) for item in items],
        next_cursor=next_cursor,
        has_more=has_more,
        limit=limit,
    )


@router.get("/{todo_id}", response_model=TodoOut)
async def get_todo(
    todo_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = await db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")
    return item


@router.put("/{todo_id}", response_model=TodoOut)
async def update_todo(
    todo_id: int,
    todo: TodoUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = await db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")

    updates = todo.model_dump(exclude_unset=True)
    if updates.get("project_id") is not None:
        await _ensure_project_owned(db, updates["project_id"], current_user.id)

    for key, value in updates.items():
        setattr(item, key, value)
    await db.commit()
    await db.refresh(item)
    return item


@router.delete("/{todo_id}", status_code=204)
async def delete_todo(
    todo_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = await db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")
    await db.delete(item)
    await db.commit()
    return
