import asyncio

import pytest
from sqlalchemy.exc import IntegrityError

from app import models


def test_foreign_key_enforced(db_session_factory):
    async def _run():
        async with db_session_factory() as db:
            db.add(models.Todo(title="孤儿", done=False, owner_id=9999))
            with pytest.raises(IntegrityError):
                await db.commit()

    asyncio.run(_run())
