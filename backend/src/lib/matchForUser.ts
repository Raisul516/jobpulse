// "How well does each of these jobs fit this user?" — used by the job list AND the notifier,
// so both always agree on what counts as a match.
import { checkEligibility, extractRequirements } from "./eligibility";
import { similarities } from "./jobEmbeddings";
import { MatchableJob, matchJob, MatchResult, Preferences } from "./matching";
import { getPreferences, StoredPreferences } from "./preferences";
import { getProfileForMatching } from "./profile";
import { detectJobField, fieldLabel } from "./fields";
import { activeFields } from "./userFields";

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

type ScorableJob = MatchableJob & { id: number; deadline: string | null };

export async function addMatches<T extends ScorableJob>(userId: number, jobs: T[]) {
  const [savedPrefs, profile] = await Promise.all([getPreferences(userId), getProfileForMatching(userId)]);
  // null = you have set neither preferences nor a CV, so there's nothing to match against
  const prefs = savedPrefs ?? (profile ? DEFAULT_PREFERENCES : null);
  const { ids: myFields, fromCv } = activeFields(savedPrefs?.fields ?? null, profile);
  const similarity = profile?.embedding
    ? await similarities(profile.embedding, jobs.map((j) => j.id))
    : new Map<number, number>();

  const withMatch = jobs.map((job) => {
    let match: MatchResult | null = null;
    const fieldId = detectJobField(job);
    const field = fieldId ? { id: fieldId, label: fieldLabel(fieldId) } : null;
    if (prefs) {
      const req = profile ? extractRequirements(`${job.title}\n${job.description ?? ""}`) : null;
      const cv =
        profile && req
          ? {
              skills: profile.skills,
              similarity: similarity.get(job.id) ?? null,
              // the job's mandatory requirements, checked against your confirmed profile
              eligibility: checkEligibility(req, profile, {
                deadline: job.deadline,
                isGovernment: job.category === "Government",
              }),
              experience: {
                min: req.minExperienceYears,
                max: req.maxExperienceYears,
                freshersWelcome: req.freshersWelcome,
                yours: profile.experienceYears,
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
    return { ...job, field, match };
  });

  return {
    jobs: withMatch,
    myFields,
    hasPreferences: prefs !== null,
    hasCvProfile: profile !== null,
    savedPrefs: savedPrefs as StoredPreferences | null,
  };
}
