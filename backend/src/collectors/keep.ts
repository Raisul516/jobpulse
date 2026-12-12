// Which postings are worth keeping, whatever platform they come from.
import { normalizeLocation } from "../lib/parseJobPage";
import { CollectedJob } from "./types";

// Some companies never take old postings down (seen: "open" jobs from 2015). After a year it's surely dead.
const MAX_AGE_DAYS = 365;

export function isTooOld(postedAt: string | undefined, now = Date.now()): boolean {
  const posted = postedAt ? Date.parse(postedAt) : NaN;
  return !Number.isNaN(posted) && now - posted > MAX_AGE_DAYS * 24 * 3600_000;
}

// Can someone in Bangladesh take this job? A place in Bangladesh, or remote without being tied to another place
// ("Remote" and "Remote, Worldwide" yes; "Remote" + "Mountain View, CA" no). No place given: keep, the user decides.
const ANYWHERE = /\b(?:remote(?:ly)?|hybrid|anywhere|world|world\s?wide|global(?:ly)?|asia|apac|fully|only|in|the|or|and|100)\b/gi;

export function fitsBangladesh(job: Pick<CollectedJob, "locationText" | "remote">): boolean {
  const place = job.locationText?.trim() ?? "";
  if (!place || /\bbangladesh\b/i.test(place)) return true;
  const city = normalizeLocation(place);
  if (city && city !== "Remote") return true;
  const remote = job.remote || city === "Remote" || /\b(?:anywhere|world\s?wide)\b/i.test(place);
  return remote && !/[a-z]/i.test(place.replace(ANYWHERE, ""));
}
