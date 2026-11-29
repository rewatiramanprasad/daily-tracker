# Daily Tracker

A SaaS app for daily life tracking: a protein planner and an expense tracker. A zodiac outfit planner comes later.

```
apps/
  api/      FastAPI + SQLModel + Alembic → Supabase Postgres   (active)
  web/      Next.js 16 + Tailwind CSS v4                       (next)
  mobile/   Expo, scaffolded only                              (later)
```

Both frontends log in with **Supabase Auth** and call the **FastAPI** backend with the
user's access token. Only the API talks to the database.

**Each app is self-contained**: its own dependencies, lockfile and CI, with no root
workspace and no shared package. Deploy each one by pointing its platform at its folder.

| App | Platform | Root directory | Build | Start |
|---|---|---|---|---|
| API | Render / Railway | `apps/api` | `uv sync --frozen && uv run alembic upgrade head` | `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Web | Vercel | `apps/web` | auto-detected (Next.js + pnpm) | auto |
| Mobile | Expo EAS | `apps/mobile` | `eas build` | n/a |

## API

```bash
cd apps/api
cp .env.example .env          # fill in the Supabase values
uv sync
uv run alembic upgrade head   # create tables + seed foods
uv run uvicorn app.main:app --reload
# docs: http://localhost:8000/docs
```

Tests (test-driven: write a failing test first):

```bash
uv run pytest -q
uv run ruff check . && uv run ruff format .
```

| Endpoint | Purpose |
|---|---|
| `GET/PATCH /v1/me` | Profile (weight, protein goal, diet). First call seeds default categories |
| `GET/POST /v1/categories` | Category → subcategory tree |
| `POST/GET/DELETE /v1/expenses` | Log, list (`from`/`to`) and delete expenses |
| `GET /v1/expenses/summary/monthly` | Month total, by category and subcategory |
| `GET /v1/expenses/summary/yearly` | Year total, 12 monthly totals, by category |
| `GET /v1/foods` | Food catalogue (`diet`, `q` filters) |
| `POST/DELETE /v1/food-logs` | Log what you ate |
| `GET /v1/protein/day` | Target, consumed, remaining and suggested food combo |

Money and protein values are returned as decimal **strings** (`"120.50"`) to avoid float rounding.

## GitHub Actions

- `api-ci.yml`: lint and tests when `apps/api` changes
- `web-ci.yml`: lint and build when `apps/web` changes
- `supabase-keepalive.yml`: daily ping so the free Supabase project doesn't pause.
  Needs the repo secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
