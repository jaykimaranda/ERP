"""The demo: one click on the login page, without a password anyone could see or reuse.

It is one shared staff account. It can only look, whatever a screen or a later
request allows: see `logged_in` in dependencies.py.
"""

import hmac
from typing import Any

import psycopg

from app import supabase
from app.config import settings
from app.database import transaction
from app.people import DEMO_EMAIL, DEMO_USERNAME, add_user
from app.problem import Problem

FIND = """select u.id::text, u.active, a.email = %s as is_demo from public.users u
          join auth.users a on a.id = u.id where u.username = %s"""


def _find(db: psycopg.Connection[Any]) -> dict[str, Any] | None:
    return db.execute(FIND, (DEMO_EMAIL, DEMO_USERNAME)).fetchone()


def _password() -> str:
    """Worked out from the secret key each time, so it is never written down anywhere."""
    return hmac.new(settings().supabase_secret_key.get_secret_value().encode(), b"erp demo login", "sha256").hexdigest()


def is_offered(db: psycopg.Connection[Any]) -> bool:
    """Off in .env, switched off on the Users page, or someone's own username is "demo": no demo."""
    if not settings().demo_login:
        return False
    user = _find(db)
    return user is None or (user["is_demo"] and user["active"])


def start() -> dict[str, Any]:
    """Logs in to the demo account, and makes it the first time."""
    with transaction() as db:
        # Two first visitors at once take turns, so there is only one demo account.
        if not _find(db):
            db.execute("lock table public.users in exclusive mode")
        # The first admin always comes first.
        if not db.execute("select 1 from public.users limit 1").fetchone() or not is_offered(db):
            raise Problem(403, "The demo isn't available right now.")
        user = _find(db)
        user_id = user["id"] if user else add_user(
            db, name="Demo staff", username=DEMO_USERNAME, password=_password(), role="staff", by=None, demo=True
        )
    tokens = supabase.log_in(DEMO_EMAIL, _password())
    if not tokens:  # The secret key was changed since the last time.
        supabase.set_password(user_id, _password())
        tokens = supabase.log_in(DEMO_EMAIL, _password())
    if not tokens:
        raise Problem(503, "The demo couldn't start. Try again.")
    return tokens
