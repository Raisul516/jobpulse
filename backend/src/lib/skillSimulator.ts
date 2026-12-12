// "What if I learned this?": which jobs' match scores go up, and by how much, if you also had these skills
// (and, if you like, a year or two more experience).
// Uses the very same scoring as the job list. Nothing is saved. Age, degree, career fields and
// "similar to your CV" stay as they are now, so the result is the effect of your choice alone.
// Only jobs in your career fields count: otherwise the best advice for a programmer could be "learn Marketing".
import { extractRequirements } from "./eligibility";
import { fieldLabel } from "./fields";
import { findJobs } from "./jobQueries";
import { findJobSkills, skillKey, SOFT_SKILLS } from "./skillGap";
import { loadScorer, ScorableJob, WhatIf } from "./matchForUser";
import { containsKeyword, isMatchableSkill, MatchResult } from "./matching";

export const MAX_SKILLS = 5;
export const MAX_YEARS = 2;

export type SimJob = { id: number; title: string; company: string; description: string | null };
export type SimEntry = { job: SimJob; now: MatchResult; scoreWith: (whatIf: WhatIf) => MatchResult };

export type BlockerKind = "filters" | "experience" | "requirement" | "score";
export type SimChange = {
  id: number;
  title: string;
  company: string;
  before: number;
  after: number;
  adds: string[]; // which of the chosen skills this job mentions
  blockedBy: { kind: BlockerKind; text: string } | null; // why it still isn't a match
};
export type Simulation = {
  newMatches: SimChange[]; // not a match now, would become one
  stronger: SimChange[]; // already a match, score goes up
  stillNot: SimChange[]; // score goes up, but still no match
  unchanged: number; // jobs that mention a chosen skill but whose score stays the same
};
export type SimOption = { skill: string; jobs: number; newMatches: number; raised: number };

const mentions = (job: SimJob, skill: string) => containsKeyword(`${job.title}\n${job.description ?? ""}`, skill);

// Why a job isn't a match, most decisive reason first.
export function blocker(match: MatchResult, threshold: number): { kind: BlockerKind; text: string } {
  if (!match.passesFilters) {
    return { kind: "filters", text: match.reasons.find((r) => !r.good)?.text ?? "Doesn't fit your filters" };
  }
  const failed = match.eligibility?.checks.filter((c) => c.status === "fail") ?? [];
  const cut = match.reasons.find((r) => r.text.includes("score cut by"));
  const kind = cut ? "experience" : failed.length ? "requirement" : "score";
  if (failed.length) return { kind, text: failed.map((c) => `${c.requirement}: ${c.reason}`).join(" · ") };
  return { kind, text: cut?.text ?? `Below your ${threshold}% threshold` };
}

export function simulate(entries: SimEntry[], whatIf: WhatIf, threshold: number): Simulation {
  const result: Simulation = { newMatches: [], stronger: [], stillNot: [], unchanged: 0 };
  for (const { job, scoreWith, now } of entries) {
    const adds = whatIf.skills.filter((s) => mentions(job, s));
    if (!adds.length && !whatIf.years) continue; // nothing changes for this job
    const then = scoreWith({ skills: adds, years: whatIf.years });
    const opens = then.isMatch && !now.isMatch;
    if (then.score <= now.score && !opens) {
      if (adds.length) result.unchanged++;
      continue;
    }
    const change: SimChange = {
      id: job.id,
      title: job.title,
      company: job.company,
      before: now.score,
      after: then.score,
      adds,
      blockedBy: then.isMatch ? null : blocker(then, threshold),
    };
    (opens ? result.newMatches : then.isMatch ? result.stronger : result.stillNot).push(change);
  }
  for (const list of [result.newMatches, result.stronger, result.stillNot]) {
    list.sort((a, b) => b.after - a.after || a.before - b.before);
  }
  return result;
}

const pointsGained = (changes: SimChange[]) => changes.reduce((sum, c) => sum + c.after - c.before, 0);

// Tries every skill on its own. Best first: most new matches, then most points on jobs that match,
// then on jobs where only the score is too low. Points on a job you can't get anyway (experience, degree) don't count.
export function rankSkills(entries: SimEntry[], skills: string[], threshold: number): SimOption[] {
  return skills
    .map((skill) => {
      const r = simulate(entries, { skills: [skill], years: 0 }, threshold);
      const raised = r.newMatches.length + r.stronger.length + r.stillNot.length;
      return {
        option: { skill, jobs: raised + r.unchanged, newMatches: r.newMatches.length, raised },
        onMatches: pointsGained([...r.newMatches, ...r.stronger]),
        onOthers: pointsGained(r.stillNot.filter((c) => c.blockedBy?.kind === "score")),
      };
    })
    .filter((x) => x.option.jobs > 0)
    .sort(
      (a, b) =>
        b.option.newMatches - a.option.newMatches ||
        b.onMatches - a.onMatches ||
        b.onOthers - a.onOthers ||
        b.option.jobs - a.option.jobs ||
        a.option.skill.localeCompare(b.option.skill)
    )
    .map((x) => x.option);
}

// ---------- One job: "what would raise my score here?" (the job's own page) ----------
export type Step = { score: number; isMatch: boolean };
export type JobImprovement = {
  threshold: number;
  now: Step;
  skills: string[]; // the job mentions these and they aren't on your CV
  oneSkill: Step | null; // with any one of them (they all count the same); null = no gain
  enough: number | null; // how many of them are enough to make it a match; null = skills alone can't
  allSkills: Step | null;
  experience: (Step & { years: number }) | null; // with the years you're short
  both: Step | null; // all skills and the years
  blockedBy: { kind: BlockerKind; text: string } | null; // what's still in the way after all of that
};

export function improveJob({ job, now, scoreWith }: SimEntry, missing: string[], yearsShort: number, threshold: number): JobImprovement {
  const skills = missing.filter((s) => mentions(job, s));
  const step = (m: MatchResult): Step => ({ score: m.score, isMatch: m.isMatch });
  const better = (m: MatchResult, than: MatchResult) => m.score > than.score || (m.isMatch && !than.isMatch);

  const one = scoreWith({ skills: skills.slice(0, 1), years: 0 });
  const all = scoreWith({ skills, years: 0 });
  const older = scoreWith({ skills: [], years: yearsShort });
  const both = scoreWith({ skills, years: yearsShort });
  const enough = now.isMatch ? -1 : skills.findIndex((_, i) => scoreWith({ skills: skills.slice(0, i + 1), years: 0 }).isMatch);

  return {
    threshold,
    now: step(now),
    skills,
    oneSkill: better(one, now) ? step(one) : null,
    enough: enough >= 0 ? enough + 1 : null,
    allSkills: better(all, now) ? step(all) : null,
    experience: yearsShort > 0 && better(older, now) ? { ...step(older), years: yearsShort } : null,
    both: yearsShort > 0 && better(both, older) && better(both, all) ? step(both) : null,
    blockedBy: both.isMatch ? null : blocker(both, threshold),
  };
}

// null = no CV skills confirmed yet
export async function improvementFor(userId: number, job: ScorableJob & SimJob): Promise<JobImprovement | null> {
  const { scoreJob, prefs, profile } = await loadScorer(userId, [job]);
  const now = scoreJob(job).match;
  if (!prefs || !now || !profile?.skills.some(isMatchableSkill)) return null;

  const mine = new Set(profile.skills.map(skillKey));
  const missing = (await findJobSkills([job.id])).filter((s) => isMatchableSkill(s) && !mine.has(skillKey(s)));
  // technical skills first; soft skills count in the score too
  missing.sort((a, b) => Number(SOFT_SKILLS.has(a)) - Number(SOFT_SKILLS.has(b)) || a.localeCompare(b));

  const asked = extractRequirements(`${job.title}\n${job.description ?? ""}`).minExperienceYears ?? 0;
  const yearsShort = profile.experienceYears === null ? 0 : Math.max(0, asked - profile.experienceYears);
  return improveJob({ job, now, scoreWith: (w) => scoreJob(job, w).match! }, missing, yearsShort, prefs.matchThreshold);
}

// ---------- All jobs in your fields (the Skill gap page) ----------
// null = no CV skills confirmed yet, so there's no score to add to
async function load(userId: number) {
  const open = await findJobs({ search: "", location: "", jobType: null, category: null, sort: "newest" }, userId);
  const { scoreJob, prefs, profile, myFields } = await loadScorer(userId, open);
  if (!prefs || !profile?.skills.some(isMatchableSkill)) return null;

  const entries: SimEntry[] = [];
  for (const job of open) {
    const { field, match } = scoreJob(job);
    if (!match || (myFields.length && !(field && myFields.includes(field.id)))) continue;
    entries.push({ job, now: match, scoreWith: (whatIf) => scoreJob(job, whatIf).match! });
  }
  return { entries, myFields, threshold: prefs.matchThreshold, mySkills: new Set(profile.skills.map(skillKey)), profile };
}

// What the page needs before you choose anything: where you stand now, and which skills are worth trying.
// years = rank the skills as if you already had this much more experience.
export async function simulatorOptionsFor(userId: number, years: number) {
  const data = await load(userId);
  if (!data) return { ready: false as const };
  const { entries, threshold, mySkills } = data;

  const heldBack: Record<BlockerKind, number> = { filters: 0, experience: 0, requirement: 0, score: 0 };
  for (const { now } of entries) if (!now.isMatch) heldBack[blocker(now, threshold).kind]++;

  const inScope = await findJobSkills(entries.map((e) => e.job.id));
  const missing = inScope.filter((s) => !SOFT_SKILLS.has(s) && !mySkills.has(skillKey(s)));
  const base = years
    ? entries.map(({ job, scoreWith }) => ({
        job,
        now: scoreWith({ skills: [], years }),
        scoreWith: (w: WhatIf) => scoreWith({ skills: w.skills, years }),
      }))
    : entries;

  return {
    ready: true as const,
    fields: data.myFields.map(fieldLabel), // empty = all jobs
    jobs: entries.length,
    matchesNow: entries.filter((e) => e.now.isMatch).length,
    heldBack,
    experienceYears: data.profile.experienceYears,
    maxSkills: MAX_SKILLS,
    maxYears: MAX_YEARS,
    options: rankSkills(base, missing.filter(isMatchableSkill), threshold),
    // "Go", "C", "R": ordinary words or letters in job text, so the match score doesn't use them
    notScored: missing.filter((s) => !isMatchableSkill(s)).sort(),
  };
}

export async function simulateFor(userId: number, whatIf: WhatIf): Promise<Simulation> {
  const data = await load(userId);
  if (!data) return { newMatches: [], stronger: [], stillNot: [], unchanged: 0 };
  // a skill you already have, or one the score can't use, changes nothing
  const skills = whatIf.skills.filter((s) => isMatchableSkill(s) && !data.mySkills.has(skillKey(s)));
  return simulate(data.entries, { ...whatIf, skills }, data.threshold);
}
