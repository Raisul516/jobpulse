// Recruitee public Careers Site API (no key needed).
//   https://{company}.recruitee.com/api/offers/
import { CollectedJob, Collector } from "./types";
import { getJson, htmlToPlainText } from "./http";

type RecruiteeOffer = {
  id: number;
  title: string;
  company_name?: string;
  description?: string;
  requirements?: string;
  location?: string;
  remote?: boolean;
  employment_type_code?: string; // "fulltime_permanent", "parttime", "internship", "contract"...
  careers_url: string;
  careers_apply_url?: string;
  published_at?: string;
  close_at?: string | null; // application deadline, when the company sets one
  status?: string;
  salary?: { min?: string | number | null; max?: string | number | null; period?: string | null; currency?: string | null };
};

// Only BDT monthly salaries are stored (JobPulse compares salaries in BDT per month)
function bdtMonthly(salary: RecruiteeOffer["salary"]): { min?: number; max?: number } {
  if (!salary || salary.currency?.toUpperCase() !== "BDT" || salary.period !== "month") return {};
  const min = Number(salary.min) || undefined;
  const max = Number(salary.max) || min;
  return { min, max };
}

export const recruitee: Collector = {
  label: "Recruitee",

  keyFromUrl(url) {
    // acme.recruitee.com  or  acme.recruitee.com/o/some-job
    const sub = url.hostname.match(/^([A-Za-z0-9-]+)\.recruitee\.com$/i)?.[1];
    return sub && !["www", "app", "api", "help", "blog"].includes(sub.toLowerCase()) ? sub : null;
  },

  async fetchJobs(company) {
    const data = await getJson<{ offers?: RecruiteeOffer[] }>(`https://${encodeURIComponent(company)}.recruitee.com/api/offers/`);
    return (data.offers ?? [])
      .filter((o) => !o.status || o.status === "published")
      .map((o): CollectedJob => {
        const salary = bdtMonthly(o.salary);
        return {
          externalId: String(o.id),
          url: o.careers_url,
          applyUrl: o.careers_apply_url ?? o.careers_url,
          title: o.title,
          company: o.company_name ?? "",
          locationText: o.location,
          remote: !!o.remote,
          jobTypeText: o.employment_type_code?.replace(/_/g, " "),
          descriptionText: [htmlToPlainText(o.description ?? ""), htmlToPlainText(o.requirements ?? "")]
            .filter(Boolean)
            .join("\n\n"),
          postedAt: o.published_at,
          deadline: o.close_at ? o.close_at.slice(0, 10) : undefined,
          salaryMin: salary.min,
          salaryMax: salary.max,
        };
      });
  },
};
