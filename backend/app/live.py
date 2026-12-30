"""Live updates: the database says that something changed, and every open screen hears it.

Only the signal travels here, never the records. A screen then asks for them again,
with its own login. Changes made in Supabase's Table Editor are heard too.
"""

import asyncio
import threading
import time
from collections.abc import AsyncIterator

import psycopg

from app.config import settings
from app.problem import Problem

# Vercel ends every request after 300 seconds on the free plan, so a line ends itself before that.
LINE_SECONDS = 270
# Vercel pauses the backend while nobody uses it. A line that died in the meantime must be noticed quickly.
NOTICE_LOSS = {"keepalives_idle": 10, "keepalives_interval": 5, "keepalives_count": 2, "tcp_user_timeout": 10_000}

_screens: set[tuple[asyncio.AbstractEventLoop, asyncio.Event]] = set()


def _tell_everyone() -> None:
    for loop, changed in list(_screens):
        try:
            loop.call_soon_threadsafe(changed.set)
        except RuntimeError:  # The server is stopping.
            pass


def _listen() -> None:
    while True:
        try:
            s = settings()
            with psycopg.connect(
                s.database_url, password=s.database_password.get_secret_value(), autocommit=True, connect_timeout=10, **NOTICE_LOSS
            ) as db:
                db.execute("listen erp_changes")
                # Something may have changed while nobody was listening.
                _tell_everyone()
                while True:
                    for _ in db.notifies(timeout=20):
                        _tell_everyone()
                    db.execute("select 1")  # Notices a lost connection.
        except (psycopg.Error, Problem):
            time.sleep(3)


def start() -> None:
    threading.Thread(target=_listen, name="live updates", daemon=True).start()


async def signals() -> AsyncIterator[str]:
    changed = asyncio.Event()
    screen = (asyncio.get_running_loop(), changed)
    _screens.add(screen)
    try:
        yield "retry: 3000\n\n"
        # Ends now and then, so the login is checked again when the screen comes back.
        until = time.monotonic() + LINE_SECONDS
        while time.monotonic() < until:
            try:
                await asyncio.wait_for(changed.wait(), 15)
            except TimeoutError:
                yield ": still here\n\n"
                continue
            changed.clear()
            yield "data: changed\n\n"
            # Many changes in a row become one.
            await asyncio.sleep(0.3)
    finally:
        _screens.discard(screen)
