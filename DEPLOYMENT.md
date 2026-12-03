# Deployment

```
push to any branch ─► CI  (API lint + tests + migrations on Postgres, web lint + types + tests + build,
                           API ↔ web types in sync)

merge/push to main ─► CI ─► migrate Supabase ─► deploy API (Vercel) ─► deploy web (Vercel)
                           each step runs only if the one before passed
```

| Workflow | When | What |
|---|---|---|
| `ci.yml` | every push (not main), every pull request | all checks |
| `cd.yml` | push to `main`, or by hand (Actions → CI/CD → Run workflow) | the same CI, then deploy |
| `supabase-keepalive.yml` | daily | keeps the free Supabase project awake |

## One-time setup

### 1. GitHub repository

```bash
git remote add origin git@github.com:<you>/daily-tracker.git
git push -u origin main
```

### 2. Vercel (API)

Live at **https://daily-tracker-api-two.vercel.app** (`/health`, `/docs`).

1. **Add New → Project**, import the repo, set **Root Directory** to `apps/api`. Vercel detects
   FastAPI (`app/main.py`) and installs from `pyproject.toml`.
2. **Settings → Environment Variables (Production)**, the same values as `apps/api/.env`:
   - `DATABASE_URL`: Supabase **transaction pooler** (port `6543`), starting
     `postgresql+asyncpg://`. Serverless opens a connection per request, and the transaction
     pooler is built for that. (Session pooler on `5432` also works, with fewer connections.)
   - `SUPABASE_URL`: `https://<project-ref>.supabase.co`, with **no** `/rest/v1`
   - `SUPABASE_JWT_SECRET`: leave **empty**. This project signs tokens with ES256 keys, which
     the API fetches from Supabase. Only very old projects need the HS256 secret here.
   - `CORS_ORIGINS`: `["https://daily-tracker-web-vert.vercel.app"]`, the website's address
     (exact, no trailing slash; without it the browser blocks every API call)
3. `apps/api/vercel.json` runs the function in **Sydney (`syd1`)**, next to the Supabase
   database (`ap-southeast-2`); each query would otherwise cross the Pacific. It also turns off
   Vercel's own Git deploys, so only the pipeline deploys, *after* migrations.
4. Get the project ID: run `npx vercel link` inside `apps/api` and read `.vercel/project.json`.

### 3. Vercel (website)

Live at **https://daily-tracker-web-vert.vercel.app**.


1. **Add New → Project**, import the repo, set **Root Directory** to `apps/web`.
2. **Settings → Environment Variables (Production)**:
   - `NEXT_PUBLIC_API_URL`: `https://daily-tracker-api-two.vercel.app`. `NEXT_PUBLIC_*` values
     are baked in at build time: after adding or changing one, **redeploy**. If it's missing,
     the site calls `http://localhost:8000`.
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the publishable/anon key only
3. `apps/web/vercel.json` turns off Vercel's own Git deploys, so only the pipeline deploys.
4. Get the IDs: run `npx vercel link` inside `apps/web` and read `.vercel/project.json`
   (`orgId`, `projectId`). Create a token at **Account Settings → Tokens**.

### 4. Supabase

**Authentication → URL Configuration**: set **Site URL** to your Vercel URL and add it to
**Redirect URLs**, so confirmation emails link to the live site, not localhost.

### 5. GitHub secrets and variables

**Settings → Environments → New environment → `production`** (add yourself as a required reviewer
if you want to approve each deploy). Then add:

| Kind | Name | Value |
|---|---|---|
| Secret | `DATABASE_URL` | same as the API project (used to run migrations) |
| Secret | `VERCEL_TOKEN` | from Vercel step 4 |
| Secret | `VERCEL_ORG_ID` | `orgId` (same for both projects) |
| Secret | `VERCEL_API_PROJECT_ID` | API project's `projectId` (step 2) |
| Secret | `VERCEL_PROJECT_ID` | website project's `projectId` (step 3) |
| Variable | `API_URL` | `https://daily-tracker-api-two.vercel.app` |
| Variable | `WEB_URL` | `https://daily-tracker-web-vert.vercel.app` |

Repository secrets (not environment) for the keep-alive job: `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

### 6. Protect main (recommended)

**Settings → Branches → Add rule** for `main`: require a pull request and require the CI checks
(`API · lint, tests, migrations`, `Web · lint, types, tests, build`, `API types are up to date`)
to pass before merging.

### 7. Daily reminders (web push)

Optional. Until these are set, the Reminders card in Settings says reminders
aren't set up, and the hourly job does nothing.

1. Make a key pair once: `cd apps/api && uv run python scripts/gen_vapid.py`.
2. API project on Vercel → **Settings → Environment Variables (Production)**:
   - `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`: from step 1 (mark the private key **Secret**).
   - `CRON_SECRET`: any long random string, e.g. `openssl rand -hex 32`.
3. GitHub → **Settings → Secrets and variables → Actions → Secrets**: add the same
   `CRON_SECRET`.
4. Redeploy (Actions → CI/CD → Run workflow), then test: Settings → Reminders →
   **Turn on notifications** → **Send a test**. To try the hourly job now:
   Actions → **Reminders** → Run workflow, hour `13`.

`.github/workflows/reminders.yml` calls `POST /v1/reminders/run` at 10:00, 13:00, 16:00,
19:00 and 21:00 India time. (Vercel's free plan only allows daily cron jobs, so GitHub
Actions does the scheduling.) On iPhone, notifications need iOS 16.4+ and the app added
to the Home Screen.

## Day to day

```bash
git switch -c feat/something
# …commit…
git push -u origin feat/something     # CI runs
# open a pull request, wait for green, merge → CI/CD deploys
```

## Things to know

- **Migrations run before the new API starts**, so the old API briefly runs on the new schema.
  Keep migrations backwards compatible: add columns and tables freely; to rename or drop,
  first ship code that no longer uses the old one, then remove it in a later deploy.
- **Cold starts**: after a quiet spell the first API request takes a few seconds while
  Vercel starts the Python function. Later requests are fast.
- **Rollback**: in either Vercel project, Deployments → pick an older one → … → Promote to
  Production. This does not undo a migration.
