# Deployment

```
push to any branch ─► CI  (API lint + tests + migrations on Postgres, web lint + types + tests + build,
                           API ↔ web types in sync)

merge/push to main ─► CI ─► migrate Supabase ─► deploy API (Render) ─► deploy web (Vercel)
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

### 2. Render (API)

1. **New → Blueprint**, pick the repo. It reads `render.yaml` and creates `daily-tracker-api`.
2. In the service's **Environment** tab, fill in the four `sync: false` values
   (the same ones as in `apps/api/.env`):
   - `DATABASE_URL`: Supabase session pooler, starting `postgresql+asyncpg://`
   - `SUPABASE_URL`: `https://<project-ref>.supabase.co`, with **no** `/rest/v1`
   - `SUPABASE_JWT_SECRET`: leave **empty**. This project signs tokens with ES256 keys, which
     the API fetches from Supabase. Only very old projects need the HS256 secret here.
   - `CORS_ORIGINS`: `["https://<your-site>.vercel.app"]` (add your own domain later)
3. **Settings → Deploy Hook**: copy the URL (keep it secret).
4. **Settings → Auto-Deploy**: make sure it is **Off**, so only the pipeline deploys.

### 3. Vercel (website)

1. **Add New → Project**, import the repo, set **Root Directory** to `apps/web`.
2. **Settings → Environment Variables (Production)**:
   - `NEXT_PUBLIC_API_URL`: the Render URL, e.g. `https://daily-tracker-api.onrender.com`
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
| Secret | `DATABASE_URL` | same as Render (used to run migrations) |
| Secret | `RENDER_DEPLOY_HOOK_URL` | from Render step 3 |
| Secret | `VERCEL_TOKEN` | from Vercel step 4 |
| Secret | `VERCEL_ORG_ID` | `orgId` |
| Secret | `VERCEL_PROJECT_ID` | `projectId` |
| Variable | `API_URL` | Render URL, no trailing slash |
| Variable | `WEB_URL` | Vercel production URL, no trailing slash |

Repository secrets (not environment) for the keep-alive job: `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

### 6. Protect main (recommended)

**Settings → Branches → Add rule** for `main`: require a pull request and require the CI checks
(`API · lint, tests, migrations`, `Web · lint, types, tests, build`, `API types are up to date`)
to pass before merging.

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
- **Render's free plan sleeps** after about 15 minutes idle. The first request then takes
  30–60 s, and the deploy job's wait covers that.
- **Rollback**: Render → Deploys → pick an older deploy → Redeploy; Vercel → Deployments →
  … → Promote to Production. Neither undoes a migration.
