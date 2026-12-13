// Two short facts for the job card, read from what is already known about the job:
//   pay        "USD 31,200–41,600 / year" (pay that isn't in taka; taka pay has its own salaryMin/Max)
//   experience "2+ years", "0–2 years" or "Freshers welcome"
import { Requirements } from "./eligibility";

export type JobFacts = { pay: string | null; experience: string | null };

const PERIODS: Record<string, string> = { annual: "year", yearly: "year", monthly: "month", weekly: "week", daily: "day", hourly: "hour" };

// Collectors that get pay in another currency write it as the description's own line (see collectors/himalayas.ts):
//   "Salary: USD 31,200 - 41,600 (annual)"
// Only that exact line counts, and only near the top, so a sentence in the job's own text is never misread.
const PAY_LINE = /^Salary: (?:([A-Z]{3}) )?([\d,]+(?:\.\d+)?)(?: - ([\d,]+(?:\.\d+)?))? \((\w+)\)$/m;

export function foreignPay(description: string | null): string | null {
  const m = description?.slice(0, 400).match(PAY_LINE);
  if (!m) return null;
  const [, currency, min, max, period] = m;
  const amount = max && max !== min ? `${min}–${max}` : min;
  const per = PERIODS[period!.toLowerCase()];
  return `${currency ? `${currency} ` : ""}${amount}${per ? ` / ${per}` : ""}`;
}

// "2 years", "6 months"; plus = "2+ years"
function span(years: number, plus = ""): string {
  if (years < 1) {
    const months = Math.round(years * 12);
    return `${months}${plus} month${months === 1 && !plus ? "" : "s"}`;
  }
  return `${years}${plus} year${years === 1 && !plus ? "" : "s"}`;
}

export function experienceText(req: Requirements): string | null {
  if (req.freshersWelcome) return "Freshers welcome";
  const { minExperienceYears: min, maxExperienceYears: max } = req;
  if (min === undefined) return null;
  if (max !== undefined) return min === max ? span(min) : `${min}–${span(max)}`;
  return min === 0 ? null : span(min, "+");
}

export function jobFacts(description: string | null, req: Requirements, hasTakaSalary: boolean): JobFacts {
  return { pay: hasTakaSalary ? null : foreignPay(description), experience: experienceText(req) };
}
