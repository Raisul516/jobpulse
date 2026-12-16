# JobPulse

[![CI](https://github.com/Raisul516/jobpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/Raisul516/jobpulse/actions/workflows/ci.yml)

**An AI job-matching and alert app for job seekers in Bangladesh.** Upload your CV, and JobPulse finds the jobs that fit you, explains why, and reminds you before deadlines.

**Live:** https://jobpulse-umber.vercel.app (free account; the first load can take about a minute while the free server wakes up)

## What it does

- **Collects jobs** from 7 sources: company career pages on 6 hiring platforms, plus remote jobs open to Bangladesh.
- **Matches jobs to your CV**: reads your CV, scores every job, and checks hard requirements (age, degree, experience) separately from the score.
- **Answers questions** in English, Bangla or Banglish ("Dhakay fresher der jonno kon software job ache?") using RAG over the job database.
- **Writes for you**: explains a match, drafts a cover letter, and shows which skills to learn next.
- **Sends alerts**: push notifications for new matches and upcoming deadlines (installable PWA).
- **Tracks applications**: saved → applied → interview → offer.

## Tech stack

| Part | Built with |
|---|---|
| Website | Next.js, React, TypeScript, Tailwind, shadcn/ui |
| API | Node.js, Express, TypeScript, Drizzle ORM |
| AI service | Python, FastAPI, fastembed (multilingual embeddings), Gemini LLM |
| Database | PostgreSQL with pgvector (meaning search) and pg_trgm (duplicate detection) |
| Hosting | Vercel, Render, Neon, GitHub Actions |
| Tests | Unit tests, pytest, Playwright end-to-end, CI on every push |

## How it fits together

```mermaid
flowchart LR
    U[User's browser] --> W[Next.js website]
    W --> A[Express API]
    A --> D[(PostgreSQL + pgvector)]
    A --> S[FastAPI AI service]
    S --> L[LLM]
    C[Job collectors] --> D
```

## Highlights

- **Measured search quality.** A labeled test set of 44 questions in three languages. Combining meaning search, keyword search and Bangla/Banglish word mapping raised search quality (nDCG@8) from **74.1 to 91.0**, and Banglish questions from 51.6 to 91.3. [Results](backend/src/eval/RESULTS.md)
- **Collects jobs only where it's allowed.** Uses official public job APIs. Sites whose rules forbid automated collection are left out.
- **Security basics.** Hashed passwords and session tokens, rate limits, and checks that stop the server from being tricked into calling private addresses.
- **Runs for free.** Deployed on free plans, with a scheduled job that wakes the server to collect jobs and send alerts.

## Run it locally

Needs Node.js, Python 3.12+ and Docker.

```
docker compose up -d                                   # database
cd backend;  npm install; npm run db:migrate; npm run dev
cd frontend; npm install; npm run dev                  # in a second terminal, then open http://localhost:3000
```

Full steps, including the AI service and environment files: [documentation/setup.md](documentation/setup.md).

## More details

- [Setup, deploy and tests](documentation/setup.md)
- [How the features work](documentation/features.md)
- [Where the jobs come from](documentation/sources.md)
- [API](documentation/api.md)
- [Roadmap](documentation/roadmap.md)
