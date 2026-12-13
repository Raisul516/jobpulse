// "How well does each of these jobs fit this user?" — used by the job list AND the notifier,
// so both always agree on what counts as a match.
import { checkEligibility, extractRequirements, Requirements } from "./eligibility";
import { similarities } from "./jobEmbeddings";
import { MatchableJob, matchJob, MatchResult, Preferences } from "./matching";
import { getPreferences, StoredPreferences } from "./preferences";
import { getProfileForMatching } from "./profile";
import { detectJobField, FieldId, fieldLabel } from "./fields";
import { activeFields } from "./userFields";
import { jobFacts } from "./jobFacts";

// Used when you uploaded a CV but haven't set preferences: no filters, default threshold.
export const DEFAULT_PREFERENCES: Preferences = {
  keywords: [],
  excludeKeywords: [],
  categories: [],
  jobTypes: [],
  locations: [],
  minSalary: null,
  matchThreshold: 70,
};

export type ScorableJob = MatchableJob & { id: number; deadline: string | null };

// What a job's text says (its field and requirements) doesn't depend on the user, and reading hundreds of texts
// is slow on a small server. So each job is read once and remembered until its text changes.
type Reading = { title: string; description: string | null; category: string; fieldId: FieldId | null; requirements: Requirements };
const readings = new Map<number, Reading>();
const MAX_READINGS = 3000;

export function readJob(job: ScorableJob): Reading {
  const known = readings.get(job.id);
  if (known && known.title === job.title && known.description === job.description && known.category === job.category) return known;
  const { title, description, category } = job;
  const reading = { title, description, category, fieldId: detectJobField(job), requirements: extractRequirements(`${title}\n${description ?? ""}`) };
  if (readings.size >= MAX_READINGS) readings.clear();
  readings.set(job.id, reading);
  return reading;
}

// Loads everything needed to score these jobs for this user once; scoring itself is then plain calculation.
// whatIf = "what if I also had these?" (lib/skillSimulator.ts): added to your own skills and experience, nothing else changes.
export type WhatIf = { skills: string[]; years: number };
export async function loadScorer(userId: number, jobs: ScorableJob[]) {
  const [savedPrefs, profile] = await Promise.all([getPreferences(userId), getProfileForMatching(userId)]);
  // null = you have set neither preferences nor a CV, so there's nothing to match against
  const prefs = savedPrefs ?? (profile ? DEFAULT_PREFERENCES : null);
  const { ids: myFields, fromCv } = activeFields(savedPrefs?.fields ?? null, profile);
  const similarity = profile?.embedding
    ? await similarities(profile.embedding, jobs.map((j) => j.id))
    : new Map<number, number>();

  function scoreJob(job: ScorableJob, whatIf?: WhatIf) {
    let match: MatchResult | null = null;
    const { fieldId, requirements } = readJob(job);
    const field = fieldId ? { id: fieldId, label: fieldLabel(fieldId) } : null;
    if (prefs) {
      const experienceYears = profile && whatIf?.years ? (profile.experienceYears ?? 0) + whatIf.years : profile?.experienceYears ?? null;
      const req = profile ? requirements : null;
      const cv =
        profile && req
          ? {
              skills: [...profile.skills, ...(whatIf?.skills ?? [])],
              similarity: similarity.get(job.id) ?? null,
              // the job's mandatory requirements, checked against your confirmed profile
              eligibility: checkEligibility(req, { ...profile, experienceYears }, {
                deadline: job.deadline,
                isGovernment: job.category === "Government",
              }),
              experience: {
                min: req.minExperienceYears,
                max: req.maxExperienceYears,
                freshersWelcome: req.freshersWelcome,
                yours: experienceYears,
              },
            }
          : undefined;
      match = matchJob(
        job,
        prefs,
        cv,
        field && myFields.length ? { label: field.label, inYours: myFields.includes(field.id), fromCv } : undefined
      );
    }
    return { field, match };
  }

  return { scoreJob, prefs, profile, myFields, savedPrefs };
}

export async function addMatches<T extends ScorableJob>(userId: number, jobs: T[]) {
  const { scoreJob, prefs, profile, myFields, savedPrefs } = await loadScorer(userId, jobs);
  return {
    // facts = pay in another currency and the experience asked for, for the job card
    jobs: jobs.map((job) => ({
      ...job,
      ...scoreJob(job),
      facts: jobFacts(job.description, readJob(job).requirements, job.salaryMin !== null || job.salaryMax !== null),
    })),
    myFields,
    hasPreferences: prefs !== null,
    hasCvProfile: profile !== null,
    savedPrefs: savedPrefs as StoredPreferences | null,
  };
}
