from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache

import psycopg
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool, PoolTimeout

from app.config import settings
from app.problem import Problem


@lru_cache(maxsize=1)
def _pool(url: str, password: str) -> ConnectionPool:
    return ConnectionPool(
        url,
        # Separate from the address, so that symbols in the password can't break it.
        kwargs={"password": password, "row_factory": dict_row, "connect_timeout": 10},
        min_size=1,
        max_size=5,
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
        raise Problem(503, "Can't connect to the database. Check your internet and DATABASE_PASSWORD in backend/.env.") from None
