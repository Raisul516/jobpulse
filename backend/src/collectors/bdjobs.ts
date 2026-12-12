// bdjobs.com — reads the PUBLIC job list page, the same page a browser loads.
//
// How bdjobs works: it's an Angular app. When the server renders a page it embeds the data it used
// in a <script id="ng-state"> JSON block. We read that block from:
//   https://bdjobs.com/h/jobs   -> the 50 newest jobs + 10 featured ones, each with a summary
//                                  (deadline, location, experience, education, salary, job type, short context)
// Since Dec 2026 the detail pages (/h/details/{id}) no longer embed the job, so jobs are built from the
// list summary alone. We don't call their internal API directly.
//
// Being polite (checked 2026-11-18 and 2026-12-11: robots.txt allows these pages; Terms call it
// "a public site with free access"):
//   - 1 request per run (hourly), cached 10 minutes (shared by all bdjobs sources)
//   - links always point back to bdjobs; JobPulse is for your personal use
import { CollectorError, htmlToPlainText } from "./http";
import { CollectedJob, Collector, SeenJob } from "./types";

const BASE = "https://bdjobs.com";
const USER_AGENT = "Mozilla/5.0 (compatible; JobPulse/0.1; personal job tracker; reads public job pages a few times a day)";
const LIST_CACHE_MS = 10 * 60 * 1000;

// ---------- reading the embedded data ----------

type NgState = Record<string, unknown>;

// Angular escapes the JSON inside the HTML (&q; for ", etc.)
export function parseNgState(html: string): NgState | null {
  const m = html.match(/<script id="ng-state" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return JSON.parse(
      m[1].replace(/&q;/g, '"').replace(/&s;/g, "'").replace(/&l;/g, "<").replace(/&g;/g, ">").replace(/&a;/g, "&")
    ) as NgState;
  } catch {
    return null;
  }
}

// The embedded HTTP responses look like { u: "<url it came from>", b: <body> }
function cachedResponse(state: NgState, urlPattern: RegExp): unknown {
  for (const value of Object.values(state)) {
    const v = value as { u?: unknown; b?: unknown } | null;
    if (v && typeof v.u === "string" && urlPattern.test(v.u)) return v.b;
  }
  return undefined;
}

async function getPage(url: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new CollectorError("Could not reach bdjobs.com.");
  }
  if (!response.ok) throw new CollectorError(`bdjobs.com answered with error ${response.status}.`);
  const html = await response.text();
  if (html.length > 5 * 1024 * 1024) throw new CollectorError("bdjobs.com page is unexpectedly large.");
  return html;
}

// ---------- list page ----------

export type BdjobsListItem = {
  Jobid: string;
  jobTitle: string;
  companyName: string;
  Cat_id: number;
  deadlineDB?: string;
  publishDate?: string;
  location?: string;
  eduRec?: string;
  experience?: string;
  jobContext?: string;
  jobDescription?: string;
  JobType?: string;
  Salary?: string;
  WorkPlace?: string;
};
export type BdjobsCategory = { id: number; name: string };

let listCache: { at: number; items: BdjobsListItem[]; categories: BdjobsCategory[] } | null = null;

export function readList(html: string): { items: BdjobsListItem[]; categories: BdjobsCategory[] } {
  const state = parseNgState(html);
  if (!state) throw new CollectorError("bdjobs.com changed its page layout (no embedded data found). The collector needs an update.");
  // old layout: the raw API response; since Dec 2026: "jobSearchCache" keyed by the search filters
  type Search = { data?: BdjobsListItem[]; premiumData?: BdjobsListItem[] };
  const cache = state.jobSearchCache as Record<string, Search> | undefined;
  const search =
    (cachedResponse(state, /JobSearch\/GetJobSearch$/) as Search | undefined) ??
    (cache ? Object.values(cache).find((v) => Array.isArray(v?.data)) : undefined);
  if (!search?.data) throw new CollectorError("bdjobs.com changed its page layout (no job list found). The collector needs an update.");

  const rawCategories = (state.categories as { data?: unknown[] } | unknown[] | undefined) ?? [];
  const list = (Array.isArray(rawCategories) ? rawCategories : (rawCategories.data ?? [])) as {
    value: number;
    label: string;
    mainObj?: { CategoryType?: number };
  }[];
  const categories = list
    .filter((c) => c.mainObj?.CategoryType === 1) // "functional" categories (IT, Bank, NGO...), not trades
    .map((c) => ({ id: Number(c.value), name: c.label.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // featured ("premium") jobs are listed separately; merge without duplicates
  const seen = new Set<string>();
  const items = [...search.data, ...(search.premiumData ?? [])].filter((item) => {
    const id = String(item.Jobid);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return { items, categories };
}

// "Tk. 50000 - 75000 (Monthly)" -> 50000 / 75000;  "--" or "Negotiable" -> nothing
export function parseListSalary(text = ""): { min?: number; max?: number } {
  if (!/monthly/i.test(text)) return {};
  const numbers = (text.replace(/,/g, "").match(/\d{3,}/g) ?? []).map(Number);
  return { min: numbers[0], max: numbers[1] ?? numbers[0] };
}

// A job from the list summary alone (the detail pages no longer embed the job).
export function listItemToJob(item: BdjobsListItem): CollectedJob {
  const id = String(item.Jobid);
  const url = `${BASE}/h/details/${id}`;
  const experience = item.experience && !/^(na|n\/a|--)$/i.test(item.experience.trim()) ? item.experience.trim() : "";
  const context = htmlToPlainText(item.jobContext || item.jobDescription || "");
  const descriptionText = [
    context && !/^as per (company )?policy\.?$/i.test(context) ? `Job context\n${context}` : "",
    item.eduRec?.trim() ? `Education\n${item.eduRec.trim()}` : "",
    experience ? `Experience\n${experience}` : "",
    item.Salary && item.Salary.trim() !== "--" ? `Salary: ${item.Salary.trim()}` : "",
    item.WorkPlace ? `Workplace: ${item.WorkPlace}` : "",
    "Summary from the bdjobs.com job list — open the original post for the full requirements.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const salary = parseListSalary(item.Salary);
  return {
    externalId: id,
    url,
    applyUrl: url,
    title: item.jobTitle.trim(),
    company: item.companyName.trim(),
    locationText: item.location,
    remote: /home|remote/i.test(`${item.WorkPlace ?? ""} ${item.location ?? ""}`),
    jobTypeText: item.JobType,
    descriptionText,
    postedAt: item.publishDate,
    deadline: item.deadlineDB ? item.deadlineDB.slice(0, 10) : undefined,
    salaryMin: salary.min,
    salaryMax: salary.max,
  };
}

// Some page loads come without the category list (seen 12 Dec 2026). Then the picker shows these: the main
// ids, checked against the jobs listed under them that day. A list sent by bdjobs always wins.
const KNOWN_CATEGORIES: BdjobsCategory[] = [
  { id: 1, name: "Accounting/Finance" },
  { id: 2, name: "Bank/Non-Bank Fin. Institution" },
  { id: 16, name: "Customer Service/Call Centre" },
  { id: 18, name: "Design/Creative" },
  { id: 30, name: "E-commerce/ Digital Marketing" },
  { id: 4, name: "Education/Training" },
  { id: 5, name: "Engineer/Architect" },
  { id: 6, name: "Garments/ Textile" },
  { id: 7, name: "General Management/Admin" },
  { id: 8, name: "IT/Telecommunication" },
  { id: 9, name: "Marketing/Sales" },
  { id: 10, name: "Media/Advertisement/Event Mgt." },
  { id: 11, name: "Healthcare/Medical" },
  { id: 12, name: "NGO/Development" },
  { id: 29, name: "Pharmaceutical" },
];

const RETRY_AFTER_MS = 3_000;

export async function bdjobsList() {
  if (listCache && Date.now() - listCache.at < LIST_CACHE_MS) return listCache;
  let list: ReturnType<typeof readList>;
  try {
    list = readList(await getPage(`${BASE}/h/jobs`));
  } catch {
    // Now and then bdjobs sends the page without its job list; the next request has it. One retry, no more.
    await new Promise((done) => setTimeout(done, RETRY_AFTER_MS));
    list = readList(await getPage(`${BASE}/h/jobs`));
  }
  listCache = { at: Date.now(), items: list.items, categories: list.categories.length ? list.categories : KNOWN_CATEGORIES };
  return listCache;
}

// ---------- detail page ----------

type BdjobsDetail = {
  JobId?: string | number;
  JobTitle?: string;
  CompnayName?: string;
  CompanyNameENG?: string;
  DeadlineDB?: string;
  JobNature?: string;
  JobLocation?: string;
  Age?: string;
  experience?: string;
  fresher?: string | null;
  EducationRequirements?: string;
  SkillsRequired?: string;
  AdditionJobRequirements?: string;
  JobDescription?: string;
  JobSalaryRangeText?: string;
  JobSalaryMinSalary?: string;
  JobSalaryMaxSalary?: string;
  ApplyURL?: string;
};

// Turns the details embedded in a bdjobs job page into a CollectedJob (also used by paste-a-link).
export function readDetail(html: string, jobId: string): CollectedJob | null {
  const state = parseNgState(html);
  if (!state) return null;
  const body = cachedResponse(state, /JobSubsystem\/jobDetails/) as { data?: BdjobsDetail | BdjobsDetail[] } | undefined;
  const d = Array.isArray(body?.data) ? body.data[0] : body?.data;
  if (!d?.JobTitle) return null;

  const section = (title: string, value?: string | null) =>
    value && value.trim() ? `${title}\n${htmlToPlainText(value)}` : "";
  const descriptionText = [
    section("Job context and responsibilities", d.JobDescription),
    section("Education", d.EducationRequirements),
    section("Experience", d.experience),
    d.Age ? `Age: ${d.Age}` : "",
    section("Additional requirements", d.AdditionJobRequirements),
    d.SkillsRequired ? `Skills: ${d.SkillsRequired}` : "",
    d.fresher ? `Fresh graduates may apply: ${d.fresher}` : "",
    d.JobSalaryRangeText ? `Salary: ${d.JobSalaryRangeText}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const min = Number(d.JobSalaryMinSalary);
  const max = Number(d.JobSalaryMaxSalary);
  const url = `${BASE}/h/details/${jobId}`;
  return {
    externalId: String(jobId),
    url,
    applyUrl: d.ApplyURL && /^https?:\/\//i.test(d.ApplyURL) ? d.ApplyURL : url,
    title: d.JobTitle.trim(),
    company: (d.CompnayName ?? d.CompanyNameENG ?? "").trim(),
    // "Rangpur (Rangpur Sadar)" -> the place names are matched to standard spellings in run.ts
    locationText: d.JobLocation,
    remote: /work from home|remote/i.test(d.JobLocation ?? ""),
    jobTypeText: d.JobNature,
    descriptionText,
    deadline: d.DeadlineDB ? d.DeadlineDB.slice(0, 10) : undefined,
    salaryMin: min > 0 ? min : undefined,
    salaryMax: max > 0 ? max : undefined,
  };
}

// bdjobs category -> JobPulse category
const CATEGORY_HINTS: Record<number, CollectedJob["categoryHint"]> = { 2: "Bank", 12: "NGO" };

// ---------- the collector ----------
// key = "all" or comma-separated bdjobs category ids, e.g. "8" (IT/Telecommunication) or "2,12"

export const bdjobs: Collector = {
  label: "bdjobs.com",
  fullListing: false, // only the newest ~60 are visible: never close a job just because it scrolled off
  intervalHours: 1, // 1 cheap request; checking hourly catches far more of the newest jobs

  keyFromUrl(url) {
    if (!/(^|\.)bdjobs\.com$/i.test(url.hostname)) return null;
    // Our own convention for the Sources page: https://bdjobs.com/h/jobs?jobpulseCategories=8,2
    const cats = url.searchParams.get("jobpulseCategories");
    return cats && /^\d+(,\d+)*$/.test(cats) ? cats : "all";
  },

  async fetchJobs(key, known) {
    const { items } = await bdjobsList();
    const wanted = key === "all" ? null : new Set(key.split(",").map(Number));
    const relevant = items.filter((item) => !wanted || wanted.has(Number(item.Cat_id)));

    return relevant.map((item): CollectedJob | SeenJob => {
      const id = String(item.Jobid);
      if (known.has(id)) return { externalId: id, unchanged: true };
      return { ...listItemToJob(item), categoryHint: CATEGORY_HINTS[Number(item.Cat_id)] };
    });
  },
};
