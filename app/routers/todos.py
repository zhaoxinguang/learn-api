import base64
import json
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app import models
from app.schemas import TodoCreate, TodoUpdate, TodoOut, TodoPage, TodoCursorPage
from app.dependencies import get_current_user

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

@router.post("", response_model=TodoOut, status_code=201)
def create_todo(
    todo: TodoCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = models.Todo(title=todo.title, done=todo.done, owner_id=current_user.id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

@router.get("", response_model=TodoPage)
def list_todos(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    done: bool | None = Query(None),
    sort: SortKey = Query("-created_at"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Todo).filter(models.Todo.owner_id == current_user.id)

    if done is not None:
        query = query.filter(models.Todo.done == done)

    total = query.count()

    desc = sort.startswith("-")
    field = sort.removeprefix("-")
    column = SORT_COLUMNS[field]
    order_clause = column.desc() if desc else column.asc()

    items = (
        query.order_by(order_clause, models.Todo.id.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return TodoPage(
        items=[TodoOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/cursor", response_model=TodoCursorPage)
def list_todos_cursor(
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None),
    done: bool | None = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Todo).filter(models.Todo.owner_id == current_user.id)

    if done is not None:
        query = query.filter(models.Todo.done == done)

    if cursor is not None:
        cursor_dt, cursor_id = _decode_cursor(cursor)
        query = query.filter(
            or_(
                models.Todo.created_at < cursor_dt,
                and_(models.Todo.created_at == cursor_dt, models.Todo.id < cursor_id),
            )
        )

    rows = (
        query.order_by(models.Todo.created_at.desc(), models.Todo.id.desc())
        .limit(limit + 1)
        .all()
    )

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
def get_todo(
    todo_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")
    return item


@router.put("/{todo_id}", response_model=TodoOut)
def update_todo(
    todo_id: int,
    todo: TodoUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")

    for key, value in todo.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{todo_id}", status_code=204)
def delete_todo(
    todo_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    item = db.get(models.Todo, todo_id)
    if not item or item.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Todo not found")
    db.delete(item)
    db.commit()
    return