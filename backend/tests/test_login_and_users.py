"""Runs the real requests against an EMPTY Supabase on this computer (`supabase start`).

It adds users, and history can't be deleted, so it refuses to run on any other database.
"""

import threading

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.database import transaction
from app.main import app
from app.routers import auth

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


@pytest.fixture(scope="module")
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


def test_wrong_login_says_the_same_each_time(admin):
    user = add(admin, "off.already")
    admin.put(f"/api/users/{user['id']}", json={"name": "Off", "role": "staff", "active": False})
    tries = [("off.already", PASSWORD), ("off.already", "not the password"), ("nobody.here", PASSWORD), ("not a name!", "x")]
    answers = [browser().post("/api/login", json={"username": u, "password": p}) for u, p in tries]
    assert {(a.status_code, a.json()["message"]) for a in answers} == {(400, "Wrong username or password.")}
    assert not any(a.cookies for a in answers)


def test_too_many_wrong_tries(admin):
    add(admin, "guessed")
    codes = [browser().post("/api/login", json={"username": "guessed", "password": f"wrong {n}"}).status_code for n in range(11)]
    assert codes == [400] * 10 + [429]
    assert browser().post("/api/login", json={"username": "GUESSED ", "password": PASSWORD}).status_code == 429
    auth._wrong.clear()
    logged_in("GUESSED ")


def test_cookies_are_hidden_from_the_page_and_run_out(admin):
    add(admin, "cookie")
    answer = browser().post("/api/login", json={"username": "cookie", "password": PASSWORD})
    cookies = answer.headers.get_list("set-cookie")
    assert len(cookies) == 2
    for cookie in cookies:
        assert "HttpOnly" in cookie and "SameSite=strict" in cookie and f"Max-Age={settings().logout_after_minutes * 60}" in cookie
    assert "token" not in answer.text


def test_only_admins_reach_users(admin):
    user = add(admin, "just.staff")
    person = {"name": "X", "username": "sneaky", "password": PASSWORD, "role": "admin"}
    for client, code in ((logged_in("just.staff"), 403), (browser(), 401)):
        assert client.get("/api/users").status_code == code
        assert client.post("/api/users", json=person).status_code == code
        assert client.put(f"/api/users/{user['id']}", json={"name": "X", "role": "admin", "active": True}).status_code == code
        assert client.put(f"/api/users/{user['id']}/password", json={"password": PASSWORD}).status_code == code


def test_adding_checks_everything_again(admin):
    good = {"name": "New Person", "username": "newbie", "password": PASSWORD, "role": "staff"}
    for change, field in (
        ({"name": "  "}, "name"), ({"username": "no spaces"}, "username"), ({"username": "ab"}, "username"),
        ({"password": "123456789"}, "password"), ({"password": "é" * 40}, "password"), ({"role": "owner"}, "role"),
    ):
        answer = admin.post("/api/users", json=good | change)
        assert (answer.status_code, answer.json()["field"]) == (422, field)
        assert "input" not in answer.text
    assert add(admin, "newbie")["username"] == "newbie"
    taken = admin.post("/api/users", json=good | {"username": "NEWBIE"})
    assert (taken.status_code, taken.json()["field"]) == (409, "username")


def test_a_failed_add_leaves_no_login_behind(admin, monkeypatch):
    before = one("select count(*) from auth.users")
    monkeypatch.setattr("app.people.write_log", lambda *a, **k: 1 / 0)
    with pytest.raises(ZeroDivisionError):
        add(admin, "halfway")
    assert one("select count(*) from auth.users") == before
    assert one("select count(*) from public.users where username = 'halfway'") == 0


def test_switching_off_works_at_once_and_role_changes_too(admin):
    user = add(admin, "leaving", "admin")
    client, url = logged_in("leaving"), f"/api/users/{user['id']}"
    assert client.get("/api/users").status_code == 200
    admin.put(url, json={"name": "Leaving", "role": "staff", "active": True})
    assert client.get("/api/users").status_code == 403
    admin.put(url, json={"name": "Leaving", "role": "staff", "active": False})
    assert client.get("/api/state").json()["account"] is None
    admin.put(url, json={"name": "Leaving", "role": "staff", "active": True})
    logged_in("leaving")


def test_always_one_admin_left(admin):
    me = admin.get("/api/state").json()["account"]
    for change in ({"role": "staff", "active": True}, {"role": "admin", "active": False}):
        assert admin.put(f"/api/users/{me['id']}", json={"name": me["name"]} | change).status_code == 400

    # Two admins switch each other off at the same moment.
    other = add(admin, "rival", "admin")
    rival = logged_in("rival")
    with transaction() as db:  # Only these two are admins.
        assert db.execute("select count(*) as n from public.users where role = 'admin' and active").fetchone()["n"] == 2
    codes = []
    both = [(admin, other), (rival, me)]
    threads = [
        threading.Thread(target=lambda c=c, u=u: codes.append(c.put(f"/api/users/{u['id']}", json={"name": u["name"], "role": "admin", "active": False}).status_code))
        for c, u in both
    ]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert one("select count(*) from public.users where role = 'admin' and active") == 1
    assert codes.count(200) == 1
    # Put the first admin back for the tests after this one.
    if admin.get("/api/users").status_code != 200:
        rival.put(f"/api/users/{me['id']}", json={"name": me["name"], "role": "admin", "active": True})
        assert rival.get("/api/users").status_code == 200
        admin.cookies = logged_in(me["username"]).cookies


def test_new_password_logs_out_everywhere(admin):
    user = add(admin, "forgetful")
    client = logged_in("forgetful")
    assert admin.put(f"/api/users/{user['id']}/password", json={"password": "a brand new one"}).status_code == 204
    assert client.get("/api/state").json()["account"] is None
    assert browser().post("/api/login", json={"username": "forgetful", "password": PASSWORD}).status_code == 400
    logged_in("forgetful", "a brand new one")


def test_logging_out_ends_only_this_login(admin):
    add(admin, "two.devices")
    phone, laptop = logged_in("two.devices"), logged_in("two.devices")
    stolen = dict(phone.cookies)
    assert phone.post("/api/logout").status_code == 204
    assert not phone.cookies
    assert TestClient(app, base_url="http://localhost", cookies=stolen).get("/api/state").json()["account"] is None
    assert laptop.get("/api/state").json()["account"]["username"] == "two.devices"


def test_an_old_token_is_renewed(admin):
    add(admin, "long.day")
    client = logged_in("long.day")
    renew = client.cookies["erp_refresh"]
    later = TestClient(app, base_url="http://localhost", cookies={"erp_access": "worn.out.token", "erp_refresh": renew})
    answer = later.get("/api/users")  # An error, and it still has to hand over the new cookies.
    assert answer.status_code == 403
    assert answer.cookies["erp_refresh"] != renew


def test_other_websites_cannot_act(admin):
    answer = admin.post("/api/logout", headers={"sec-fetch-site": "cross-site"})
    assert answer.status_code == 403
    assert admin.get("/api/users").status_code == 200
    # A plain form on another website can't send JSON.
    form = admin.post("/api/login", content='{"username": "a", "password": "b"}', headers={"content-type": "text/plain"})
    assert form.status_code == 422


def test_the_log_has_names_and_no_passwords(admin):
    with transaction() as db:
        rows = db.execute("select person, action, record, detail from public.activity_log").fetchall()
    text = str(rows)
    assert {"added", "updated", "reset the password of"} <= {r["action"] for r in rows}
    assert PASSWORD not in text and "brand new" not in text and "Role: admin → staff" in text


# ---------- The demo ----------


@pytest.fixture
def demo_on(monkeypatch):
    monkeypatch.setattr(settings(), "demo_login", True)
    auth._demos.clear()


def test_the_demo_is_off_unless_turned_on(admin, monkeypatch):
    monkeypatch.setattr(settings(), "demo_login", False)
    assert browser().get("/api/state").json()["demo"] is False
    assert browser().post("/api/demo").status_code == 403
    assert one("select count(*) from public.users where username = 'demo'") == 0


def test_the_demo_is_one_staff_account_that_can_only_look(admin, demo_on):
    assert browser().get("/api/state").json()["demo"] is True
    # Two first visitors at the same moment share one account.
    visitors, codes = [browser(), browser()], []
    threads = [threading.Thread(target=lambda v=v: codes.append(v.post("/api/demo").status_code)) for v in visitors]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert codes == [200, 200]
    assert one("select count(*) from public.users where username = 'demo'") == 1
    for visitor in visitors:
        account = visitor.get("/api/state").json()["account"]
        assert (account["role"], account["demo"]) == ("staff", True)
        assert visitor.get("/api/users").status_code == 403
    refused = visitors[0].put(f"/api/users/{account['id']}/password", json={"password": PASSWORD})
    assert (refused.status_code, "view only" in refused.json()["message"]) == (403, True)
    assert visitors[0].post("/api/logout").status_code == 204
    assert visitors[1].get("/api/state").json()["account"]  # The other visitor stays.


def test_nobody_can_take_over_the_demo(admin, demo_on):
    demo = next(u for u in admin.get("/api/users").json() if u["demo"])
    url = f"/api/users/{demo['id']}"
    assert admin.put(url, json={"name": "Demo", "role": "admin", "active": True}).status_code == 400
    assert admin.put(f"{url}/password", json={"password": PASSWORD}).status_code == 400
    taken = admin.post("/api/users", json={"name": "X", "username": "Demo", "password": PASSWORD, "role": "staff"})
    assert (taken.status_code, taken.json()["field"]) == (409, "username")
    assert browser().post("/api/login", json={"username": "demo", "password": "**********"}).status_code == 400


def test_switching_the_demo_off_and_on(admin, demo_on):
    demo = next(u for u in admin.get("/api/users").json() if u["demo"])
    url, visitor = f"/api/users/{demo['id']}", browser()
    visitor.post("/api/demo")
    assert admin.put(url, json={"name": demo["name"], "role": "staff", "active": False}).status_code == 200
    assert visitor.get("/api/state").json() | {"logout_after_minutes": 0} == {
        "account": None, "logout_after_minutes": 0, "setup_url": None, "demo": False}
    assert browser().post("/api/demo").status_code == 403
    admin.put(url, json={"name": demo["name"], "role": "staff", "active": True})
    assert browser().post("/api/demo").status_code == 200


def test_the_demo_still_opens_after_a_new_secret_key(admin, demo_on, monkeypatch):
    monkeypatch.setattr("app.demo._password", lambda: "as if made from another key")
    assert browser().post("/api/demo").status_code == 200


def test_the_demo_has_a_limit(admin, demo_on, monkeypatch):
    monkeypatch.setattr(auth, "DEMOS", 2)
    assert [browser().post("/api/demo").status_code for _ in range(3)] == [200, 200, 429]
