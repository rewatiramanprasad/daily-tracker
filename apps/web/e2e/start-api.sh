#!/usr/bin/env bash
# Starts the real API for E2E tests on a fresh, throwaway SQLite database.
# It never talks to Supabase: tokens come from e2e/mock-supabase.ts, signed with
# the same E2E_JWT_SECRET. Environment variables beat apps/api/.env.
set -euo pipefail
cd "$(dirname "$0")/../../api"

db_dir="$(mktemp -d)"
export DATABASE_URL="sqlite+aiosqlite:///${db_dir}/e2e.db"
export SUPABASE_URL=""
export SUPABASE_JWT_SECRET="${E2E_JWT_SECRET:-e2e-jwt-secret-not-for-production}"
export CORS_ORIGINS="[\"http://localhost:${E2E_WEB_PORT:-3100}\"]"
export VAPID_PUBLIC_KEY="" VAPID_PRIVATE_KEY="" CRON_SECRET=""

# Belt and braces: only ever migrate the throwaway database.
uv run python -c 'import sys; from app.config import get_settings; sys.exit(not get_settings().database_url.startswith("sqlite"))' \
  || { echo "E2E API refused to start: DATABASE_URL is not SQLite" >&2; exit 1; }

uv run alembic upgrade head
exec uv run uvicorn app.main:app --port "${E2E_API_PORT:-8100}"
