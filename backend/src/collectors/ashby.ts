// Ashby public Job Posting API (no key needed).
//   https://api.ashbyhq.com/posting-api/job-board/{organization}
import { CollectedJob, Collector } from "./types";
import { getJson, htmlToPlainText } from "./http";

type AshbyJob = {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location?: string }[];
  employmentType?: string; // "FullTime" | "PartTime" | "Intern" | "Contract" | "Temporary"
  isRemote?: boolean;
  workplaceType?: string; // "Remote" | "Hybrid" | "OnSite"
  isListed?: boolean;
  descriptionPlain?: string;
  descriptionHtml?: string;
  publishedAt?: string;
  jobUrl: string;
  applyUrl?: string;
};

export const ashby: Collector = {
  label: "Ashby",

  keyFromUrl(url) {
    // jobs.ashbyhq.com/acme  or  jobs.ashbyhq.com/acme/<job id>
    if (!/^jobs\.ashbyhq\.com$/i.test(url.hostname)) return null;
    const first = url.pathname.split("/").filter(Boolean)[0];
    return first && /^[A-Za-z0-9_.%-]+$/.test(first) ? decodeURIComponent(first) : null;
  },

  async fetchJobs(organization) {
    const board = await getJson<{ jobs?: AshbyJob[] }>(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(organization)}`
    );
    return (board.jobs ?? [])
      .filter((j) => j.isListed !== false)
      .map((j): CollectedJob => {
        const others = (j.secondaryLocations ?? []).map((l) => l.location).filter(Boolean);
        return {
          externalId: j.id,
          url: j.jobUrl,
          applyUrl: j.applyUrl ?? j.jobUrl,
          title: j.title,
          // Ashby doesn't send the company's display name; the source name is used instead (see run.ts)
          company: "",
          locationText: j.location,
          remote: !!j.isRemote || j.workplaceType === "Remote",
          // "FullTime" -> "Full Time", "Intern" -> "Intern" (mapped to JobPulse types in run.ts)
          jobTypeText: j.employmentType?.replace(/([a-z])([A-Z])/g, "$1 $2"),
          descriptionText: [
            j.descriptionPlain ?? htmlToPlainText(j.descriptionHtml ?? ""),
            others.length ? `Also open in: ${others.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
          postedAt: j.publishedAt,
        };
      });
  },
};
