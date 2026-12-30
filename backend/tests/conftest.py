"""Runs the real requests against an EMPTY Supabase on this computer (`supabase start`).

It adds users, and history can't be deleted, so it refuses to run on any other database.
"""

import threading

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.database import transaction
from app.main import app

LOCAL = ("http://127.0.0.1:", "http://localhost:")
if not settings().supabase_url.startswith(LOCAL) or not any(h in settings().database_url for h in ("@127.0.0.1:", "@localhost:")):
    pytest.exit("These tests only run on a local Supabase.", 1)

PASSWORD = "a long password"


def browser(**headers: str) -> TestClient:
    return TestClient(app, base_url="http://localhost", headers=headers)


def logged_in(username: str, password: str = PASSWORD) -> TestClient:
    client = browser()
    answer = client.post("/api/login", json={"username": username, "password": password})
    assert answer.status_code == 200, answer.text
    return client


def one(query: str, *values):
    with transaction() as db:
        return next(iter(db.execute(query, values).fetchone().values()))


@pytest.fixture(scope="session")
def admin() -> TestClient:
    person = {"name": "Test Admin", "username": "Boss", "password": PASSWORD}
    guest = browser()
    assert guest.get("/api/state").json()["setup_url"].endswith("/api/setup")

    # Not from another device, and not from another website.
    assert browser(**{"x-forwarded-host": "localhost:3000"}).post("/api/setup", json=person).status_code == 403
    assert TestClient(app, base_url="http://evil.example").post("/api/setup", json=person).status_code == 400
    assert "access-control-allow-origin" not in guest.options(
        "/api/setup", headers={"origin": "https://evil.example", "access-control-request-method": "POST"}
    ).headers
    # The first admin comes before any demo.
    settings().demo_login = True
    assert guest.get("/api/state").json()["demo"] is False
    assert guest.post("/api/demo").status_code == 403
    settings().demo_login = False
    assert guest.post("/api/setup", json=person | {"password": "too short"}).json()["field"] == "password"

    # Two people at the same moment: only one becomes the first admin.
    answers = []
    people = [person, person | {"username": "second"}]
    threads = [threading.Thread(target=lambda p=p: answers.append((p["username"], browser().post("/api/setup", json=p).status_code))) for p in people]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(code for _, code in answers) == [201, 409]
    assert one("select count(*) from public.users") == one("select count(*) from auth.users") == 1
    winner = next(name for name, code in answers if code == 201)
    assert guest.get("/api/state").json()["setup_url"] is None
    return logged_in(winner)


def add(admin: TestClient, username: str, role: str = "staff") -> dict:
    answer = admin.post("/api/users", json={"name": username.title(), "username": username, "password": PASSWORD, "role": role})
    assert answer.status_code == 201, answer.text
    return answer.json()
