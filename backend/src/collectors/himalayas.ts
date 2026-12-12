// Himalayas — remote jobs, through its free public API (no key needed).
//   docs:  https://himalayas.app/docs/remote-jobs-api
//   terms: https://himalayas.app/terms#api (read in full 2026-12-12). What they ask, and how it's done here:
//     - Apply must use the applicationLink they send, unchanged      -> applyUrl
//     - name Himalayas visibly, with a link to the job               -> job card, job page, end of the description
//     - don't pass the jobs on to other sites                        -> JobPulse only shows them to you
//     - cache, stay within the limits, remove jobs once they expire  -> below; closed when they leave the list
//
// JobPulse asks only for jobs that someone living in Bangladesh can apply to (worldwide jobs included) and
// that are internships, entry or mid level: about 500 jobs, at 20 per request. Senior and manager jobs are
// another ~400. Keyless callers share one allowance, so the list is read every 6 hours, not every 3.
import { CollectedJob, Collector } from "./types";
import { CollectorError, getJson, htmlToPlainText, pause } from "./http";

type HimalayasJob = {
  title: string;
  companyName: string;
  employmentType?: string; // "Full Time", "Contractor", "Intern"...
  minSalary?: number | null;
  maxSalary?: number | null;
  salaryPeriod?: string;
  currency?: string | null;
  seniority?: string[];
  locationRestrictions?: string[]; // countries you may live in; empty = anywhere
  description?: string;
  pubDate?: number; // seconds
  expiryDate?: number; // seconds: the latest the job stays listed
  applicationLink: string;
  guid: string; // the job's page on Himalayas
};

const SEARCH = "https://himalayas.app/jobs/api/search";
const SEARCHES = ["seniority=Entry-level,Mid-level", "employment_type=Intern"];
const MAX_PAGES = 60;
const CACHE_MS = 10 * 60 * 1000;

let cache: { at: number; jobs: CollectedJob[] } | null = null;

function payText(job: HimalayasJob): string {
  if (!job.minSalary && !job.maxSalary) return "";
  const amounts = [...new Set([job.minSalary, job.maxSalary].filter(Boolean))].map((n) => n!.toLocaleString("en-US"));
  return `Salary: ${job.currency ?? ""} ${amounts.join(" - ")} (${job.salaryPeriod ?? "annual"})`.replace(/\s+/g, " ");
}

export function himalayasToJob(job: HimalayasJob): CollectedJob {
  const places = job.locationRestrictions ?? [];
  const openTo = places.length === 0 ? "anyone, worldwide" : places.length <= 4 ? places.join(", ") : `${places.length} countries, including Bangladesh`;
  return {
    externalId: job.guid,
    url: job.guid,
    applyUrl: job.applicationLink,
    title: job.title,
    company: job.companyName,
    remote: true,
    jobTypeText: job.employmentType,
    descriptionText: [
      `Remote job, open to: ${openTo}`,
      payText(job),
      htmlToPlainText(job.description ?? ""),
    ]
      .filter(Boolean)
      .join("\n\n"),
    payNotInBdt: true,
    postedAt: job.pubDate ? new Date(job.pubDate * 1000).toISOString() : undefined,
  };
}

export const himalayas: Collector = {
  label: "Himalayas (remote jobs)",
  sourceName: "Himalayas (remote jobs)",
  intervalHours: 6,

  // One source for everyone in Bangladesh, whichever Himalayas page the link points to
  keyFromUrl: (url) => (/^(www\.)?himalayas\.app$/i.test(url.hostname) ? "BD-entry" : null),

  async fetchJobs() {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.jobs;
    const found = new Map<string, CollectedJob>(); // a job can be in both searches, or move between pages
    for (const search of SEARCHES) {
      for (let page = 1; ; page++) {
        // Stopping halfway would make the jobs we didn't reach look closed, so fail instead.
        if (page > MAX_PAGES) throw new CollectorError("Himalayas has more jobs than expected. The collector needs an update.");
        const url = `${SEARCH}?country=BD&${search}&ai_training=hide&sort=nameAToZ&page=${page}`;
        const { jobs } = await getJson<{ jobs?: HimalayasJob[] }>(url);
        if (!Array.isArray(jobs)) throw new CollectorError("Himalayas changed its answer. The collector needs an update.");
        if (jobs.length === 0) break;
        for (const job of jobs) {
          const expired = job.expiryDate !== undefined && job.expiryDate * 1000 < Date.now();
          const adult = /\b18\s?\+|onlyfans|adult content/i.test(job.title);
          if (!expired && !adult) found.set(job.guid, himalayasToJob(job));
        }
        await pause(1_100);
      }
    }
    cache = { at: Date.now(), jobs: [...found.values()] };
    return cache.jobs;
  },
};
