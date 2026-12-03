from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"

    # Supabase Postgres, e.g.
    # postgresql+asyncpg://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
    database_url: str = "sqlite+aiosqlite:///./dev.db"

    # https://<ref>.supabase.co — used to fetch the JWKS for verifying user tokens
    supabase_url: str = ""
    # Only for projects still on the legacy HS256 JWT secret. Leave empty to use JWKS.
    supabase_jwt_secret: str = ""

    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:8081"]

    # Web Push (daily reminders). Generate with: uv run python scripts/gen_vapid.py
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    # Contact for push services: a mailto: or https: URL you own.
    vapid_subject: str = "https://daily-tracker-web-vert.vercel.app"
    # Shared secret the hourly GitHub Action sends to /v1/reminders/run. Empty = run disabled.
    cron_secret: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
