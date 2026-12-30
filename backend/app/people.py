"""The rules for a user, used by the first setup and by the Users page."""

from typing import Annotated, Any, Literal

import psycopg
from pydantic import AfterValidator, BeforeValidator, StringConstraints

from app import supabase
from app.activity import write_log
from app.problem import Problem

Role = Literal["admin", "staff"]

DEMO_USERNAME = "demo"
# Unlike any email made from a username, so the demo can't be entered with a typed password.
DEMO_EMAIL = "demo@demo.erp.invalid"


def _password(value: str) -> str:
    if len(value) < 10:
        raise ValueError("Use at least 10 characters for the password.")
    if len(value.encode()) > 72:  # Supabase can't use more than this
        raise ValueError("That password is too long.")
    return value


PersonName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Username = Annotated[
    str, BeforeValidator(lambda v: v.strip().lower() if isinstance(v, str) else v), StringConstraints(pattern=r"^[a-z0-9._-]{3,30}$")
]
NewPassword = Annotated[str, AfterValidator(_password)]


def add_user(
    db: psycopg.Connection[Any], *, name: str, username: str, password: str, role: Role, by: tuple[str, str] | None,
    demo: bool = False,
) -> str:
    """`by` is the id and name of the admin. The first admin and the demo add themselves."""
    if username == DEMO_USERNAME and not demo:
        raise Problem(409, "This username is kept for the demo.", "username")
    # Two admins adding the same username take turns.
    db.execute("select pg_advisory_xact_lock(hashtext('add user'), hashtext(%s))", (username,))
    if db.execute("select 1 from public.users where username = %s", (username,)).fetchone():
        raise Problem(409, "Someone already has this username.", "username")
    email = DEMO_EMAIL if demo else supabase.hidden_email(username)
    # When the connection dropped while adding someone, their login may be left without a user.
    leftover = db.execute(
        "select id::text from auth.users a where email = %s and not exists (select from public.users u where u.id = a.id)", (email,)
    ).fetchone()
    if leftover:
        supabase.delete_login(leftover["id"])
    user_id = supabase.create_login(email, password)
    try:
        # Part of the caller's transaction. Saved here, so a failure can still take the login back.
        db.execute(
            "insert into public.users (id, username, name, role) values (%s, %s, %s, %s)", (user_id, username, name, role)
        )
        log_id, log_name = by or (user_id, name)
        write_log(db, (log_id, log_name), "Users", "added", name, f"{username}, {role}")
        db.commit()
    except BaseException:
        db.rollback()
        supabase.delete_login(user_id)
        raise
    return user_id
