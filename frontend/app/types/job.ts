// Must match the backend's Job type (backend/src/types/job.ts).
export type JobType = "Full-time" | "Part-time" | "Internship" | "Contract";
export type JobCategory = "Government" | "Private" | "Bank" | "NGO" | "Internship";

export type Job = {
  id: number;
  title: string;
  company: string;
  location: string;
  jobType: JobType;
  category: JobCategory;
  salaryMin: number | null; // BDT per month; null = not stated
  salaryMax: number | null;
  description: string | null;
  applyUrl: string | null;
  deadline: string | null; // "YYYY-MM-DD"
  status: "open" | "expired" | "closed";
  isDemo: boolean;
  savedStatus: "saved" | "applied" | "interview" | "offer" | "rejected" | null; // null = not saved
  field?: { id: string; label: string } | null; // career field read from the job's text; null = not clear
  match?: MatchResult | null; // null until you set your preferences
  // read from the job's text by the backend (backend/src/lib/jobFacts.ts); missing on lists that don't send them
  facts?: { pay: string | null; experience: string | null }; // pay = in another currency, e.g. "USD 1,000–1,500 / month"
};

// How well a job fits your preferences (worked out by the backend, see backend/src/lib/matching.ts)
export type MatchResult = {
  score: number; // 0–100
  passesFilters: boolean;
  isMatch: boolean;
  reasons: { text: string; good: boolean }[];
  // each part's own score (0–100) and its share of the average; experienceFactor < 1 = cut for less experience
  breakdown?: { parts: { label: string; score: number; share: number }[]; experienceFactor: number };
  eligibility: Eligibility | null; // null = no confirmed CV profile
};

// The job's mandatory requirements checked against your profile (backend/src/lib/eligibility.ts)
export type EligibilityStatus = "pass" | "fail" | "unknown";
export type Eligibility = {
  status: EligibilityStatus | "none"; // none = no requirements found in the job text
  checks: { requirement: string; status: EligibilityStatus; reason: string }[];
};
