import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.problem import Problem

ENV_FILE = Path(__file__).parents[1] / ".env"

# Vercel sets this by itself. There the settings come from the project's Environment Variables.
ON_VERCEL = bool(os.environ.get("VERCEL"))
SETTINGS_PLACE = "Vercel's Environment Variables" if ON_VERCEL else "backend/.env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    supabase_url: str = ""
    supabase_secret_key: SecretStr = SecretStr("")
    database_url: str = ""
    database_password: SecretStr = SecretStr("")
    # Lets anyone who can open the login page look around as the demo account.
    demo_login: bool = False
    # People are logged out after this long without using the app.
    logout_after_minutes: int = Field(default=60, ge=5)


@lru_cache(maxsize=1)
def _read(_changed: float) -> Settings:
    return Settings()


def settings() -> Settings:
    """Reads .env again after it changes, so there is no need to restart."""
    found = _read(ENV_FILE.stat().st_mtime if ENV_FILE.exists() else 0)
    missing = [
        name.upper()
        for name in ("supabase_url", "supabase_secret_key", "database_url", "database_password")
        if not str(getattr(value := getattr(found, name), "get_secret_value", lambda: value)()).strip()
    ]
    if missing:
        raise Problem(503, f"Not set up yet. Fill in {' and '.join(missing)} in {SETTINGS_PLACE}, then try again.")
    return found
