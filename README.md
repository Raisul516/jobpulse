# JobPulse

[![CI](https://github.com/Raisul516/jobpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/Raisul516/jobpulse/actions/workflows/ci.yml)

Job-intelligence and alert app for Bangladesh. Anyone can create a free account. See [documentation/roadmap.md](documentation/roadmap.md) for the plan.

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

## Login

- **Anyone can create an account** (email + password, at least 10 characters) from the login page. Each account has its own CV, preferences, saved jobs and notifications; the jobs are shared by everyone.
- The **first account is the admin**: it takes over the data made before there were accounts, and only it sees **Sources** and **Add a job from a link** (and can merge duplicates). The API answers 403 to anyone else there.
- Limits: 5 new accounts per IP per hour (50 per hour in total); AI features 8 calls per person and 20 in total per 10 minutes, to stay inside the free Gemini quota.
- Anyone except the admin can delete their account (and everything that is only theirs) at the bottom of **My profile**.
- Passwords are stored as scrypt hashes. A login lasts 30 days in an HttpOnly cookie; only a hash of the session token is kept in the database.
- 10 wrong passwords from one IP in 15 minutes → login is blocked for 15 minutes (restart the backend to clear it).
- Forgot a password? `cd backend && npm run reset-password -- someone@example.com` prints a new random password for that account and logs it out everywhere (uses `DATABASE_URL`, so set it to Neon's for the online site).
- When deployed behind HTTPS, set `NODE_ENV=production` (or `COOKIE_SECURE=true`) in `backend/.env` so the cookie is only sent over HTTPS.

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

## AI answers (RAG)

JobPulse uses RAG (Retrieval-Augmented Generation): the backend **finds** the right facts in your own database (jobs closest in meaning via pgvector, your CV profile, the match and eligibility checks), and only those are given to an LLM, which **writes** the answer. The LLM never sees the rest of the database and may only recommend jobs it was given.

- **Ask JobPulse** (http://localhost:3000/ask): retrieval is hybrid search (meaning + words, see the evaluation below); ask in English, Bangla or Banglish, e.g. "Dhakay fresher der jonno kon software job ache?". Recommended jobs are shown under the answer.
- **Explain with AI** on every job page: what in your CV matches, what's missing, and a tip for applying (cached, so asking again costs nothing).
- **Cover letter** on every job page: English or Bangla (government jobs get the আবেদনপত্র format), formal or friendly, plus your own notes. Edit it, then Copy or Download .txt. Your name is not sent to the AI: it signs with `[Your Name]` and the browser fills in the name from My profile.
- Setup: get a free key at https://aistudio.google.com/apikey, copy `ai-service/.env.example` to `ai-service/.env` and set `LLM_API_KEY`, then restart the AI service. Without a key everything else still works; these two features say they are off.
- Any OpenAI-compatible provider works (`LLM_BASE_URL`, `LLM_MODEL`), e.g. Groq.
- Max 20 AI answers per 10 minutes, to stay inside free limits.
- Privacy: the question, the job texts and your CV profile (skills, education, experience, summary — not your name or date of birth) are sent to the LLM provider. Free tiers may use data to improve their models.

### Measuring retrieval quality (RAG evaluation)

`npm run eval:rag` (in `backend/`, with Docker Postgres and the AI service running) measures how well search finds the right jobs:

- A fixed, labeled test set (`backend/src/eval/dataset.ts`): 40 made-up Bangladeshi job posts and 44 questions in English, Banglish and Bangla, each with the jobs a human would call relevant. 12 of them are **held-out** questions, written after tuning and never used for it, to catch overfitting.
- It builds a separate `jobpulse_eval` database (your real data is never touched), embeds the jobs like real ones, runs every method and reports Recall@5/8, Precision@3, MRR and nDCG@8 in [backend/src/eval/RESULTS.md](backend/src/eval/RESULTS.md).
- Methods compared: **vector** (pgvector, meaning), **keyword** (Postgres full-text, weighted title > company/location > description), **hybrid** (both, fused with Reciprocal Rank Fusion), and hybrid with **query expansion** (generic words like "chakri"/"চাকরি" dropped, common Bangla/Banglish job words mapped to English, `backend/src/lib/queryExpansion.ts`).

| Method | nDCG@8 all | nDCG@8 held-out | MRR all |
|---|---|---|---|
| vector only (before) | 74.1 | 71.3 | 74.3 |
| hybrid | 76.9 | 66.8 | 81.3 |
| **hybrid + expanded keywords (used by Ask JobPulse)** | **91.0** | **92.7** | **94.8** |

Bangla and Banglish questions improved most (nDCG vs vector only: Banglish 51.6 → 91.3, Bangla 54.9 → 86.9). Adding the English words to the embedded text as well did not help overall, so it isn't used.

## Career fields
A job's **category** says who the employer is (Government, Bank, NGO...). Its **career field** says what the work is (software, accounting, teaching...; 18 fields in `backend/src/lib/fields.ts`).
- When you confirm your CV, JobPulse finds your fields from your skills, degree and summary, and shows why ("because your CV has PyTorch, BERT...").
- Every job gets a field from its title, or else its description. When neither is clear it gets none, and its score isn't touched.
- Jobs in your fields score higher and are listed first. Other jobs are only lowered, never hidden, because a guess can be wrong.
- Change the fields on *My profile* or *Preferences*: your own choice always wins and a new CV doesn't overwrite it. *Use the fields from my CV* switches back.
- It's done by rules, so it's free and works without the AI service. The 40 labelled jobs of the RAG test set are used as a test (they were also used to write the rules, so that isn't an independent accuracy figure).

## Skill gap (http://localhost:3000/skills)

Which skills do the jobs that suit you ask for, and which are missing from your CV?

- Your **target jobs** = the 60 open jobs closest in meaning to your CV (all open jobs if you have no CV yet).
- The AI service reads each job's skills with the same skill list used for CVs (`POST /extract-skills`), in the background together with the embeddings. Words that are also normal English ("Express Systems Ltd", "go") only count when written in a skill list ("Node.js, Express, MongoDB").
- Skills are counted per job and split into **Missing from your CV** and **You have these**; soft skills and languages are shown separately.
- **Make a learning plan**: the LLM gets only the top gaps with their numbers and your CV profile, and writes the 3 skills to learn first, a 4-week plan and a project idea.

### On a job's own page: How to raise this score

Open any job to see the skills it mentions that aren't on your CV, and what the score would become with one of them, with all of them, with the years of experience you're short, and with both. If 2 of 5 skills are enough to reach your threshold, it says so; if a degree or your filters are in the way, it says that too. Same calculation as below.

### What if I learned this?

Pick up to 5 missing skills, and optionally 1 or 2 more years of experience, to see which jobs' match scores would change: new matches, matches that get stronger, and jobs that still don't match with the reason ("2–4 years experience: You have 1 year").

- It runs the **same scoring as the job list** (`matchJob`) with your choice added, so the numbers always agree. No AI call, nothing is saved.
- Only open jobs in your career fields count; otherwise the "best" skill for a programmer could be Marketing. No fields known yet = all jobs.
- Skills are ordered by new matches first, then by points gained on jobs where only the score is too low. Points on a job you can't get anyway (degree, experience) don't push a skill up.
- It also counts what holds your other jobs back (experience, another requirement, the score), because learning a skill doesn't help with a job that wants 5 years.
- "Similar to your CV" and your career fields stay as they are, so the real score after updating your CV can be a little different. "Go", "C" and "R" can't be tried: the score ignores them, as they look like ordinary words.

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

## API

- `GET /api/health` (open; every other `/api` route needs you to be logged in)
- `GET /api/auth/status`, `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `DELETE /api/auth/account` `{ password }`
- `GET /api/jobs?search=&location=&jobType=&category=&sort=` — `sort`: `newest`, `deadline`, `salary-high`, `salary-low`. Expired jobs are hidden.
- `&field=` — a career field id, or `mine` for all of yours
- `GET /api/fields` → `{ all, detected, chosen, active }`, `PUT /api/fields` `{ fields: string[] | null }` (null = follow the CV)
- `GET /api/jobs/locations`
- `GET /api/jobs/similar?title=&company=` — open jobs that may be the same vacancy
- `GET /api/jobs/:id`

### AI (RAG)

- `POST /api/ai/ask` `{ question }` → `{ answer, model, recommended, jobs }`
- `POST /api/ai/explain/:jobId` → `{ text, model, cached }`
- `POST /api/ai/cover-letter/:jobId` `{ language: "en"|"bn", tone: "formal"|"friendly", notes }` → `{ text, model, namePlaceholder }`
- `GET /api/skills/gap` → `{ jobsAnalyzed, basedOnCv, mySkills, gaps, strengths, softSkills }`
- `POST /api/skills/plan` → `{ text, model, cached }` (AI learning plan for the top gaps)

### CV profile (web page: http://localhost:3000/profile)

Free and private: no AI API, nothing leaves the computer.
1. Upload a PDF/DOCX CV → the ai-service reads the text and finds name, date of birth, skills, education, experience and summary **by rules** (`ai-service/app/cv_parser.py`, skill list in `skills.py`).
2. The result is a **draft**. Nothing is used until you check it and press *Confirm profile*.
3. On confirm, the profile is turned into an embedding (`paraphrase-multilingual-MiniLM-L12-v2`, understands Bangla) and compared with every job's embedding (pgvector).

- `GET /api/profile`, `POST /api/profile/cv` (multipart field `cv`, max 5 MB), `PUT /api/profile`, `DELETE /api/profile` (deletes profile and all uploaded CV text)
- Jobs get embeddings in the background (on startup, every 10 minutes, and after each collection) when the ai-service is running.

### Preferences and matching (web page: http://localhost:3000/preferences)

- `GET /api/preferences` / `PUT /api/preferences` — keywords, excluded title words, categories, job types, locations, minimum salary, match threshold (default 70%), notifications on/off
- Every job in `GET /api/jobs` gets `match: { score, passesFilters, isMatch, reasons }` once preferences are set. Add `matchesOnly=true` and/or `sort=best-match`.
- **Filters are separate from the score**: a job that fails a filter is never a match, whatever its score.
- The score is a weighted average of the parts you have: your keywords (40%), similarity to your CV (35%), your CV skills found in the job (25%). Keyword in the title = 70, each extra title keyword +15, each description-only keyword +5. CV similarity: cosine 0.2 → 0%, 0.6 → 100% (starting calibration). See `backend/src/lib/matching.ts`.

### Notifications (Web Push) — turn on at http://localhost:3000/preferences

- **New match**: a real (not demo) job added in the last 7 days that matches you (score ≥ threshold, passes filters, not ineligible). Up to 3 separate notifications, more become one summary.
- **Deadline reminders**: jobs you saved but haven't applied to, 3 days and 1 day before the deadline.
- Each job notifies once (`notification_log`). Runs every 30 minutes and right after new jobs are embedded.
- Setup: VAPID keys in `backend/.env` (`npx web-push generate-vapid-keys`). Push works on `http://localhost` in Chrome/Edge/Firefox; **on a phone the site must be served over HTTPS** (deploy, or a tunnel).
- Only endpoints of real push services (Google, Mozilla, Microsoft, Apple) are accepted — the server POSTs to them, so anything else could be abused (SSRF).
- `GET /api/push/config`, `GET /api/push/devices`, `POST/DELETE /api/push/subscribe`, `POST /api/push/test`, `POST /api/push/run`
- Service worker: `frontend/public/sw.js`; app manifest: `frontend/app/manifest.ts` (installable PWA).

### Eligibility (pass / fail / unknown)

With a confirmed CV profile, every job gets `match.eligibility`: mandatory requirements read from the job text by rules (`backend/src/lib/eligibility.ts`) — age limit (checked on the circular's "as on" date, else the deadline), minimum education level, subject, CGPA (4.00 scale), years of experience — each checked against your profile.
- `fail` blocks a match whatever the score; `unknown` (e.g. no date of birth, degree still in progress) is shown but doesn't block.
- "preferred / is a plus / advantage" sentences are ignored; "fresh graduates may apply" removes the experience requirement.
- **Experience is a big factor in the score.** Formats read: "At least 5 years", "2+ years", "1 to 2 years", "0-2 yrs", "৩ বছরের অভিজ্ঞতা", "6 months", and an "Experience" heading with the years on the next line. If you have fewer years than the minimum, the whole score is cut: 1 year short ×0.6, 2 short ×0.35, 3–4 short ×0.15, 5+ short ×0.05. A job far below your level (more than 2 years over its maximum) gets ×0.9. Set your years on My profile (a CV that says "fresh graduate" with no jobs listed reads as 0).
- Always confirm in the original circular: this is read automatically.

### Automatic sources (web page: http://localhost:3000/sources)

JobPulse checks company career pages on **SmartRecruiters, Greenhouse, Lever, Workable, Ashby and Recruitee** through their official public job APIs (made for companies to show their jobs elsewhere, no key needed) — 10 seconds after the backend starts, then every 3 hours (`COLLECT_INTERVAL_HOURS` to change, `COLLECT_DISABLED=1` to turn off).

How to find a company's platform: open its careers page and click a job or "Apply" — the link shows it, e.g. `apply.workable.com/acme`, `jobs.ashbyhq.com/acme`, `acme.recruitee.com`, `jobs.lever.co/acme`, `boards.greenhouse.io/acme`, `jobs.smartrecruiters.com/Acme`. Paste that link on the Sources page. (Recruitee companies on their own domain, e.g. careers.acme.com, can't be detected; use the `acme.recruitee.com` address.) Salaries are only stored when given in BDT per month.

**Remote jobs from Himalayas:** the *Add remote jobs* button adds internships, entry-level and mid-level jobs that someone living in Bangladesh can apply to (about 500, read every 6 hours), through the [Himalayas API](https://himalayas.app/docs/remote-jobs-api). Its [terms](https://himalayas.app/terms#api) allow this: apply links go to Himalayas unchanged, Himalayas is named on every job, the jobs aren't passed on, and they're closed when they leave the list.

Two rules keep the list useful:
- **Skip jobs abroad** (on by default, per source): keeps jobs in Bangladesh and remote jobs that aren't tied to another place. A big international company on SmartRecruiters (over 100 postings, e.g. Delivery Hero / foodpanda) is asked for its Bangladesh jobs only.
- Postings **over a year old** are skipped, and saved ones are closed. Some companies never take them down.

- Complete new jobs with nothing similar already saved are added automatically. Within one company's own list only the same title counts as similar.
- Jobs with missing details or that look like an existing job wait in the review list (`/import`), with the reason.
- Changed postings are updated; postings removed from the company site close the job (unless another source still lists it).

API:
- `GET /api/sources`
- `POST /api/sources` `{ url, category }` — paste any careers-page or job link from a supported platform
- `POST /api/sources/:id/run` — check now
- `PATCH /api/sources/:id` `{ enabled?, bangladeshOnly?, defaultCategory? }`

**Companies with open jobs for Bangladesh** when checked on 2026-12-13 (paste the link on the Sources page): [Delivery Hero / foodpanda](https://careers.smartrecruiters.com/DeliveryHero), [Flyte Solutions](https://careers.smartrecruiters.com/FlyteSolutionsLtd), [QIMA](https://careers.smartrecruiters.com/QIMA), [Ozeol](https://ozeol.recruitee.com/), [hosting.com](https://apply.workable.com/hosting-dot-c-om/), [Rwazi](https://jobs.ashbyhq.com/rwazi) and [Supabase](https://jobs.ashbyhq.com/supabase) (both remote, worldwide).

**bdjobs.com is not collected** (removed 2026-12-12): its robots.txt allows named search engines only and closes the whole site to every other bot. An earlier version of JobPulse read its newest-jobs page because only part of that file had been read. Collecting from it again needs written permission from bdjobs.

**Sites checked and NOT collected automatically** (2026-12-11): nextjobz.com.bd (Terms forbid automated scraping without written permission), skill.jobs (Terms forbid aggregating or copying content), chakri.com (down), alljobs.teletalk.com.bd (needs written permission). You can still paste a single job link from these on "Add a job from a link" — pages with schema.org `JobPosting` data (e.g. nextjobz) are read in full.

Other boards looked at on 2026-12-13: Remotive (robots.txt closes `/api/`), Arbeitnow (focused on Germany, not tried), Jobicy (its API rules allow it, but only about 40 jobs a week fit Bangladesh and nearly all are senior), ReliefWeb (NGO jobs; needs an approved app name first, see https://apidoc.reliefweb.int/).

Not available (checked 2026-11-18): chakri.com was down (Cloudflare error 523), smartjob.portal.gov.bd didn't answer. Teletalk alljobs is on hold — its terms require written permission.

To support another platform, add a file in `backend/src/collectors/` that implements `Collector` (see `types.ts`) and register it in `collectors/index.ts`.

### Saved jobs / application tracker (web page: http://localhost:3000/saved)

- `GET /api/saved` — my saved jobs, nearest deadline first
- `PUT /api/saved/:jobId` `{ status?, notes? }` — save a job, or change its status (`saved`, `applied`, `interview`, `offer`, `rejected`) / notes
- `DELETE /api/saved/:jobId` — remove from saved

Every job in `GET /api/jobs` includes `savedStatus` (`null` = not saved). Jobs whose deadline has passed (Bangladesh time) are marked `expired` when the server starts and every hour after.

### Paste-a-link imports (web page: http://localhost:3000/import)

- `POST /api/imports` `{ url }` — reads the page and saves a **draft** (same link twice returns the first one)
- `GET /api/imports?status=pending|approved|rejected`
- `GET /api/imports/:id`
- `POST /api/imports/:id/approve` `{ job: {...} }` to create a job, or `{ linkToJobId }` if it's the same vacancy as an existing job
- `POST /api/imports/:id/reject`

Imported pages are only fetched from public addresses (private/local network addresses are refused), with a 15 s timeout and 3 MB limit. PDF links aren't parsed yet — fill those in by hand.
