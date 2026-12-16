# Setup, deploy and tests

How to run JobPulse on your computer, deploy it for free, and run the tests. Back to the [README](../README.md).

## Folders

| Folder | What it is |
|---|---|
| `frontend/` | Next.js web app (port 3000), styled with shadcn/ui (Neutral theme, light and dark) |
| `backend/` | Express + TypeScript REST API (port 4000) |
| `ai-service/` | Python + FastAPI: reads CVs and makes embeddings (port 8000, this computer only) |
| `documentation/` | Plan and decisions |
| `docker-compose.yml` | PostgreSQL database for development (port 5433) |

## First-time setup

1. Copy `.env.example` → `.env` (root) and `backend/.env.example` → `backend/.env`; use the same password in both.
2. Start the database: `docker compose up -d`
3. Backend: `cd backend`, `npm install`, `npm run db:migrate`, `npm run db:seed`
4. Frontend: `cd frontend`, `npm install`

5. AI service (Python 3.12+):
   ```
   cd ai-service
   py -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt
   ```
   The embedding model (~220 MB) downloads automatically the first time it's used.

## Every day

- `docker compose up -d` (database)
- `cd backend` → `npm run dev`
- `cd frontend` → `npm run dev`, then open http://localhost:3000
- `cd ai-service` → `.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` (needed for CV upload and CV matching; everything else works without it)
- AI service tests: `cd ai-service` → `.venv\Scripts\python -m pytest`

## Deploy (free)

| Part | Where | Notes |
|---|---|---|
| Database | [Neon](https://neon.tech) | Postgres with pgvector + pg_trgm. Use the **pooled** connection string. |
| AI service | [Render](https://render.com) | `ai-service/Dockerfile`: the same embedding model as on your computer, loaded in a way that needs about 200 MB (the free plan has 512 MB). |
| Backend | Render | Runs database migrations on every start. |
| Website | [Vercel](https://vercel.com) | Root directory `frontend`, env `BACKEND_URL`. `/api/*` is forwarded to the backend, so the login cookie stays on the website's own address. |
| Wake-up | GitHub Actions | `.github/workflows/keep-awake.yml` wakes the backend every 3 hours to collect jobs and send notifications. |

1. **Render** → New → Blueprint → this repo. `render.yaml` sets up both services and asks for `DATABASE_URL` (Neon), `LLM_API_KEY` (Gemini, as in `ai-service/.env`) and the three `VAPID_*` values (as in `backend/.env`). The secret between the two services is made by Render.
2. Check that the AI service really got the address `https://jobpulse516-ai.onrender.com`. If not, change `AI_SERVICE_URL` on the backend.
3. **Vercel** → Add New Project → this repo → Root Directory `frontend` → env `BACKEND_URL` = the backend's Render address.
4. **GitHub repo** → Settings → Secrets and variables → Actions → Variables → `BACKEND_URL` = the same address.
5. Open the website and create your account right away: the first account becomes the admin. (Not needed if you copied your local database to Neon, because your account comes along and becomes the admin.)

Limits of the free setup:
- Both Render services sleep after 15 minutes without use, and share 750 hours a month. The first visit after a sleep takes about a minute.
- GitHub may start the wake-ups late or skip some, and pauses them after 60 days without commits (re-enable in the Actions tab).

## End-to-end tests (real browser)

`e2e/` uses Playwright: it creates a **separate** database `jobpulse_e2e` (your real data is never touched), starts a test backend on port 4100 and a production build of the website on 3100, then Chromium creates an account, filters and saves jobs, checks the AI pages fail politely without an AI service, and logs out and in.

```
cd e2e
npm install
npx playwright install chromium   # first time only
npm test                          # needs the Docker database running
```

The same tests run on GitHub CI (job "End-to-end").

## Useful backend commands

| Command | Does |
|---|---|
| `npm run db:generate` | Create a new migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the database |
| `npm run db:seed` | Reset demo jobs (only rows marked `is_demo`) |
| `npm run db:studio` | Browse the database in your browser |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run unit tests (parser, URL safety) |
