// Workable public job widget API (no key needed; it's what companies embed on their own careers pages).
//   https://apply.workable.com/api/v1/widget/accounts/{account}?details=true
import { CollectedJob, Collector } from "./types";
import { getJson, htmlToPlainText } from "./http";

type WorkableJob = {
  title: string;
  shortcode: string;
  employment_type?: string; // "Full-time", "Part-time", "Contract", "Internship"...
  telecommuting?: boolean;
  url: string;
  application_url?: string;
  published_on?: string;
  city?: string;
  state?: string;
  country?: string;
  experience?: string;
  education?: string;
  description?: string;
  locations?: { city?: string; region?: string; country?: string }[];
};

// Words that come right after apply.workable.com/ but aren't company accounts
const NOT_ACCOUNTS = new Set(["j", "api", "jobs", "login", "signup"]);

export const workable: Collector = {
  label: "Workable",

  keyFromUrl(url) {
    // apply.workable.com/acme/  or  apply.workable.com/acme/j/ABC123  or  acme.workable.com
    if (/^apply\.workable\.com$/i.test(url.hostname)) {
      const first = url.pathname.split("/").filter(Boolean)[0];
      return first && !NOT_ACCOUNTS.has(first.toLowerCase()) && /^[A-Za-z0-9_-]+$/.test(first) ? first : null;
    }
    const sub = url.hostname.match(/^([A-Za-z0-9-]+)\.workable\.com$/i)?.[1];
    return sub && !["www", "apply", "jobs", "help"].includes(sub.toLowerCase()) ? sub : null;
  },

  async fetchJobs(account) {
    const board = await getJson<{ name?: string; jobs?: WorkableJob[] }>(
      `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(account)}?details=true`
    );
    return (board.jobs ?? []).map((j): CollectedJob => {
      const place = j.locations?.[0] ?? { city: j.city, region: j.state, country: j.country };
      return {
        externalId: j.shortcode,
        url: j.url,
        applyUrl: j.application_url ?? j.url,
        title: j.title,
        company: board.name ?? "",
        locationText: [place.city, place.region, place.country].filter(Boolean).join(", "),
        remote: !!j.telecommuting,
        jobTypeText: j.employment_type,
        descriptionText: [
          htmlToPlainText(j.description ?? ""),
          j.experience ? `Experience: ${j.experience}` : "",
          j.education ? `Education: ${j.education}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        postedAt: j.published_on,
      };
    });
  },
};
