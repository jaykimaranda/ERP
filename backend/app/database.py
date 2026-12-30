from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache
from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import Header
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool, PoolTimeout

from app.config import ON_VERCEL, SETTINGS_PLACE, settings
from app.problem import Problem


@lru_cache(maxsize=1)
def _pool(url: str, password: str) -> ConnectionPool:
    return ConnectionPool(
        url,
        # Separate from the address, so that symbols in the password can't break it.
        kwargs={"password": password, "row_factory": dict_row, "connect_timeout": 10},
        min_size=1,
        # Vercel can run several copies of the backend, and Supabase's session pooler has few places.
        max_size=3 if ON_VERCEL else 5,
        timeout=12,
        check=ConnectionPool.check_connection,
        open=True,
    )


@contextmanager
def transaction() -> Iterator[psycopg.Connection[DictRow]]:
    """Everything inside is saved together, or not at all."""
    s = settings()
    try:
        with _pool(s.database_url, s.database_password.get_secret_value()).connection() as db:
            yield db
    except PoolTimeout:
        raise Problem(503, f"Can't connect to the database. Check your internet and DATABASE_PASSWORD in {SETTINGS_PLACE}.") from None


# Made by the screen for each change. The same change sent again has the same key.
ChangeKey = Annotated[UUID | None, Header(alias="x-change-key")]


def already_saved(db: psycopg.Connection[Any], key: UUID | None) -> bool:
    """True when this change was saved before, but the answer got lost on the way."""
    if key is None:
        return False
    db.execute("delete from public.saved_changes where created_at < now() - interval '1 day'")
    # Waits when the same change is being saved right now.
    return not db.execute("insert into public.saved_changes (key) values (%s) on conflict do nothing returning key", (key,)).fetchone()
