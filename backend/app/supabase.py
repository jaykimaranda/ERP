"""Talks to Supabase Auth, which keeps the passwords. We never save one."""

from functools import lru_cache
from typing import Any

import httpx
import jwt

from app.config import settings
from app.problem import Problem

http = httpx.Client(timeout=15)


def hidden_email(username: str) -> str:
    """Supabase needs an email. Nobody can own a .invalid address, so no mail can go out."""
    return f"{username}@erp.invalid"


def _call(method: str, path: str, body: dict[str, Any] | None = None) -> httpx.Response:
    s = settings()
    key = s.supabase_secret_key.get_secret_value()
    headers = {"apikey": key}
    if key.startswith("eyJ"):  # Supabase's older kind of key
        headers["Authorization"] = f"Bearer {key}"
    try:
        response = http.request(method, f"{s.supabase_url.rstrip('/')}/auth/v1{path}", json=body, headers=headers)
    except httpx.HTTPError:
        raise Problem(503, "Can't reach Supabase. Check your internet connection.") from None
    if response.status_code == 429:
        raise Problem(429, "Too many tries. Wait a few minutes, then try again.")
    if response.status_code in (401, 403) or response.status_code >= 500:
        raise Problem(503, "Supabase didn't accept the request. Check SUPABASE_SECRET_KEY in backend/.env.")
    return response


def _check(response: httpx.Response) -> dict[str, Any]:
    if response.is_success:
        return response.json()
    code = response.json().get("error_code")
    if code == "weak_password":
        raise Problem(400, "That password is too easy to guess. Use a longer one.", "password")
    if code == "email_exists":
        raise Problem(409, "Someone already has this username.", "username")
    raise Problem(502, "Supabase couldn't save the login. Try again.")


def log_in(username: str, password: str) -> dict[str, Any] | None:
    response = _call("POST", "/token?grant_type=password", {"email": hidden_email(username), "password": password})
    return response.json() if response.is_success else None


def refresh(token: str) -> dict[str, Any] | None:
    response = _call("POST", "/token?grant_type=refresh_token", {"refresh_token": token})
    return response.json() if response.is_success else None


def log_out(access_token: str) -> None:
    """Ends this login only. The person stays logged in on their other devices."""
    s = settings()
    headers = {"apikey": s.supabase_secret_key.get_secret_value(), "Authorization": f"Bearer {access_token}"}
    try:
        http.post(f"{s.supabase_url.rstrip('/')}/auth/v1/logout?scope=local", headers=headers)
    except httpx.HTTPError:
        pass  # The cookies are removed anyway.


def create_login(username: str, password: str) -> str:
    body = {"email": hidden_email(username), "password": password, "email_confirm": True}
    return _check(_call("POST", "/admin/users", body))["id"]


def set_password(user_id: str, password: str) -> None:
    """Supabase also logs the person out everywhere."""
    _check(_call("PUT", f"/admin/users/{user_id}", {"password": password}))


def delete_login(user_id: str) -> None:
    _call("DELETE", f"/admin/users/{user_id}")


@lru_cache(maxsize=1)
def _public_keys(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url)


def read_token(token: str) -> dict[str, Any] | None:
    """What a login token says, if Supabase made it and it hasn't run out."""
    issuer = f"{settings().supabase_url.rstrip('/')}/auth/v1"
    try:
        key = _public_keys(f"{issuer}/.well-known/jwks.json").get_signing_key_from_jwt(token)
        return jwt.decode(
            token, key, algorithms=["ES256", "RS256"], audience="authenticated", issuer=issuer,
            leeway=60, options={"require": ["exp", "sub", "session_id"]},
        )
    except jwt.PyJWKClientConnectionError:
        raise Problem(503, "Can't reach Supabase. Check your internet connection.") from None
    except jwt.PyJWTError:
        return None
