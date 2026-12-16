# Where the jobs come from

Which job sites JobPulse reads, how, and which sites it does not read and why. Back to the [README](../README.md).

## Automatic sources (web page: http://localhost:3000/sources)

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
