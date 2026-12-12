// SmartRecruiters public Posting API (no key needed; it's what company career pages use).
//   list:   https://api.smartrecruiters.com/v1/companies/{company}/postings
//   detail: https://api.smartrecruiters.com/v1/companies/{company}/postings/{id}
import { CollectedJob, Collector } from "./types";
import { getJson, htmlToPlainText, pause } from "./http";
import { fitsBangladesh, isTooOld } from "./keep";

type Location = { city?: string; region?: string; country?: string; remote?: boolean; fullLocation?: string };
type Listing = { id: string; name: string; releasedDate?: string; location?: Location };
type ListPage = { totalFound: number; content: Listing[] };
type Detail = {
  id: string;
  name: string;
  company?: { name?: string };
  location?: Location;
  typeOfEmployment?: { label?: string };
  releasedDate?: string;
  postingUrl?: string;
  applyUrl?: string;
  jobAd?: { sections?: Record<string, { title?: string; text?: string }> };
};

const API = "https://api.smartrecruiters.com/v1/companies";
const PAGE_SIZE = 100;
const MAX_POSTINGS = 500;

const placeOf = (l?: Location) => l?.fullLocation ?? [l?.city, l?.region].filter(Boolean).join(", ");

export const smartRecruiters: Collector = {
  label: "SmartRecruiters",

  keyFromUrl(url) {
    // jobs.smartrecruiters.com/NiftyCodersPvtLtd/744000...-trainee-engineer  or  careers.smartrecruiters.com/NiftyCodersPvtLtd
    if (!/(^|\.)smartrecruiters\.com$/i.test(url.hostname)) return null;
    const first = url.pathname.split("/").filter(Boolean)[0];
    return first && /^[A-Za-z0-9_-]+$/.test(first) ? first : null;
  },

  async fetchJobs(company, _known, { bangladeshOnly = false } = {}) {
    const key = encodeURIComponent(company);
    let listings: Listing[] = [];
    let country = "";
    for (let offset = 0; offset < MAX_POSTINGS; offset += PAGE_SIZE) {
      const page = await getJson<ListPage>(`${API}/${key}/postings?limit=${PAGE_SIZE}&offset=${offset}${country}`);
      // A big international company (Delivery Hero: about 800 postings): ask for its jobs in Bangladesh only.
      if (bangladeshOnly && !country && page.totalFound > PAGE_SIZE) {
        country = "&country=bd";
        offset = -PAGE_SIZE; // start again from the first page
        await pause(500);
        continue;
      }
      listings.push(...page.content);
      if (page.content.length < PAGE_SIZE || listings.length >= page.totalFound) break;
      await pause(500);
    }

    if (bangladeshOnly) {
      listings = listings.filter((l) => fitsBangladesh({ locationText: placeOf(l.location), remote: l.location?.remote }));
    }

    const jobs: CollectedJob[] = [];
    for (const listing of listings) {
      if (isTooOld(listing.releasedDate)) continue; // not worth a download
      // The list doesn't include the job text; the detail call does (we need it for deadline and salary).
      const d = await getJson<Detail>(`${API}/${key}/postings/${encodeURIComponent(listing.id)}`);
      const sections = Object.values(d.jobAd?.sections ?? {});
      const descriptionText = sections
        .filter((s) => s.text)
        .map((s) => `${s.title ?? ""}\n${htmlToPlainText(s.text!)}`)
        .join("\n\n");

      jobs.push({
        externalId: d.id,
        url: d.postingUrl ?? `https://jobs.smartrecruiters.com/${key}/${d.id}`,
        applyUrl: d.applyUrl,
        title: d.name,
        company: d.company?.name ?? company,
        locationText: placeOf(d.location),
        remote: d.location?.remote,
        jobTypeText: d.typeOfEmployment?.label,
        descriptionText,
        postedAt: d.releasedDate,
      });
      await pause(300);
    }
    return jobs;
  },
};
