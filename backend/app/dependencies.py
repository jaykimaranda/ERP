"""Who is asking, and what they may do. Every request that needs a login goes through here."""

from typing import Annotated, Any

from fastapi import Depends, Request, Response
from pydantic import BaseModel

from app import supabase
from app.config import settings
from app.database import transaction
from app.people import DEMO_EMAIL, Role
from app.problem import Problem

ACCESS, REFRESH = "erp_access", "erp_refresh"


class Account(BaseModel):
    id: str
    username: str
    name: str
    role: Role
    demo: bool = False


def by(account: Account) -> tuple[str, str]:
    """Whose name goes in the log."""
    return account.id, account.name


# ---------- Cookies ----------
# The page can't read these, so a script on the page can't steal a login.
# Every request renews them, so they run out after a time without use.


def save_cookies(request: Request, response: Response, tokens: dict[str, Any] | None) -> None:
    for name, key in ((ACCESS, "access_token"), (REFRESH, "refresh_token")):
        if tokens is None:
            response.delete_cookie(name, path="/api")
        else:
            response.set_cookie(
                name, tokens[key], max_age=settings().logout_after_minutes * 60, path="/api", httponly=True, samesite="strict",
                secure=request.headers.get("x-forwarded-proto") == "https",
            )


# ---------- Who is asking ----------


def find_account(claims: dict[str, Any]) -> Account | None:
    # The session is gone after logging out or a password reset, even if the token hasn't run out.
    with transaction() as db:
        row = db.execute(
            """select u.id::text, u.username, u.name, u.role, a.email = %s as demo from public.users u
               join auth.sessions s on s.user_id = u.id
               join auth.users a on a.id = u.id
               where u.id = %s and s.id = %s and u.active""",
            (DEMO_EMAIL, claims["sub"], claims["session_id"]),
        ).fetchone()
    return Account(**row) if row else None


def who(request: Request) -> Account | None:
    access, renew = request.cookies.get(ACCESS), request.cookies.get(REFRESH)
    if not renew:
        return None
    tokens: dict[str, Any] | None = {"access_token": access, "refresh_token": renew}
    claims = supabase.read_token(access) if access else None
    if not claims:
        tokens = supabase.refresh(renew)
        claims = supabase.read_token(tokens["access_token"]) if tokens else None
    # main.py puts these on the answer, also when the answer is an error.
    request.state.tokens = tokens
    return find_account(claims) if claims else None


def logged_in(request: Request) -> Account:
    account = who(request)
    if not account:
        raise Problem(401, "Log in again.")
    # Here, and not in each request, so a request added later can't forget it.
    if account.demo and request.method not in ("GET", "HEAD"):
        raise Problem(403, "The demo is view only, so this wasn't saved.")
    return account


LoggedIn = Annotated[Account, Depends(logged_in)]


def admin_only(account: LoggedIn) -> Account:
    if account.role != "admin":
        raise Problem(403, "Only admins can do this.")
    return account


Admin = Annotated[Account, Depends(admin_only)]
