"""Logging in and out, and making the first admin."""

import time

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app import demo, supabase
from app.config import settings
from app.database import transaction
from app.dependencies import ACCESS, Account, find_account, who
from app.people import NewPassword, PersonName, Username, add_user
from app.problem import Problem

router = APIRouter(prefix="/api")


# ---------- Slowing down guesses ----------

TRIES, MINUTES = 10, 5
_wrong: dict[str, list[float]] = {}

DEMOS, DEMO_MINUTES = 30, 10
_demos: list[float] = []


def check_tries(username: str) -> None:
    since = time.monotonic() - MINUTES * 60
    for name in list(_wrong):
        _wrong[name] = [t for t in _wrong[name] if t > since]
        if not _wrong[name]:
            del _wrong[name]
    if len(_wrong.get(username, [])) >= TRIES:
        raise Problem(429, f"Too many wrong tries. Wait {MINUTES} minutes, then try again.")


# ---------- The requests ----------


class Login(BaseModel):
    username: str
    password: str


class FirstAdmin(BaseModel):
    name: PersonName
    username: Username
    password: NewPassword


class State(BaseModel):
    account: Account | None
    logout_after_minutes: int
    # Where to make the first admin. Only while there are no users.
    setup_url: str | None = None
    # Whether the login page offers the demo.
    demo: bool = False


@router.get("/state")
def state(request: Request) -> State:
    minutes = settings().logout_after_minutes
    account = who(request)
    if account:
        return State(account=account, logout_after_minutes=minutes)
    with transaction() as db:
        empty = db.execute("select not exists (select from public.users) as empty").fetchone()["empty"]
        if empty:
            return State(account=None, logout_after_minutes=minutes, setup_url=f"{request.base_url}api/setup")
        return State(account=None, logout_after_minutes=minutes, demo=demo.is_offered(db))


@router.post("/login")
def log_in(login: Login, request: Request) -> Account:
    username = login.username.strip().lower()
    check_tries(username)
    tokens = supabase.log_in(supabase.hidden_email(username), login.password)
    claims = supabase.read_token(tokens["access_token"]) if tokens else None
    account = find_account(claims) if claims else None
    if not account:
        # The same message each time, so nobody can find out which usernames exist.
        _wrong.setdefault(username, []).append(time.monotonic())
        if tokens:
            supabase.log_out(tokens["access_token"])
        raise Problem(400, "Wrong username or password.")
    _wrong.pop(username, None)
    request.state.tokens = tokens
    return account


@router.post("/demo")
def start_demo(request: Request) -> Account:
    # For everyone together: behind the screens' server, visitors can't be told apart.
    since = time.monotonic() - DEMO_MINUTES * 60
    _demos[:] = [t for t in _demos if t > since]
    if len(_demos) >= DEMOS:
        raise Problem(429, "The demo is busy. Try again in a few minutes.")
    _demos.append(time.monotonic())
    tokens = demo.start()
    claims = supabase.read_token(tokens["access_token"])
    account = find_account(claims) if claims else None
    if not account:
        raise Problem(503, "The demo couldn't start. Try again.")
    request.state.tokens = tokens
    return account


@router.post("/logout", status_code=204)
def log_out(request: Request) -> None:
    request.state.tokens = None
    if token := request.cookies.get(ACCESS):
        supabase.log_out(token)


@router.post("/setup", status_code=201)
def set_up(person: FirstAdmin, request: Request) -> None:
    # This server only listens on this computer. Anyone else can only come in
    # through the screens' server, which always adds this header.
    if "x-forwarded-host" in request.headers:
        raise Problem(403, "Open this page on the computer where the ERP runs.")
    with transaction() as db:
        # Two people at once take turns here, so only one can be first.
        db.execute("lock table public.users in exclusive mode")
        if db.execute("select 1 from public.users limit 1").fetchone():
            raise Problem(409, "This is already set up. Log in instead.")
        add_user(db, name=person.name, username=person.username, password=person.password, role="admin", by=None)
