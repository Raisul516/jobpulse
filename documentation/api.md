# API

The backend REST API. Feature-specific routes are also listed in [features.md](features.md) and [sources.md](sources.md). Back to the [README](../README.md).

## General

- `GET /api/health` (open; every other `/api` route needs you to be logged in)
- `GET /api/auth/status`, `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `DELETE /api/auth/account` `{ password }`
- `GET /api/jobs?search=&location=&jobType=&category=&sort=` — `sort`: `newest`, `deadline`, `salary-high`, `salary-low`. Expired jobs are hidden.
- `&field=` — a career field id, or `mine` for all of yours
- `GET /api/fields` → `{ all, detected, chosen, active }`, `PUT /api/fields` `{ fields: string[] | null }` (null = follow the CV)
- `GET /api/jobs/locations`
- `GET /api/jobs/similar?title=&company=` — open jobs that may be the same vacancy
- `GET /api/jobs/:id`

## AI (RAG)

- `POST /api/ai/ask` `{ question }` → `{ answer, model, recommended, jobs }`
- `POST /api/ai/explain/:jobId` → `{ text, model, cached }`
- `POST /api/ai/cover-letter/:jobId` `{ language: "en"|"bn", tone: "formal"|"friendly", notes }` → `{ text, model, namePlaceholder }`
- `GET /api/skills/gap` → `{ jobsAnalyzed, basedOnCv, mySkills, gaps, strengths, softSkills }`
- `POST /api/skills/plan` → `{ text, model, cached }` (AI learning plan for the top gaps)
