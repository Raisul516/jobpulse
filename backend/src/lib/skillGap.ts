// Skill gap: which skills do the jobs that suit you ask for, and which of them are missing from your CV?
//   1. Pick your target jobs: the open jobs closest in meaning to your CV (or all open jobs if there's no CV yet).
//   2. Count how many of them ask for each skill (job skills are found by the ai-service, same list as CVs).
//   3. Skills you have = strengths, skills you don't = gaps, most asked first.
import { and, eq, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { db } from "../db/client";
import { jobs } from "../db/schema";
import { AiServiceError, learningPlan, LlmProfile } from "./aiService";
import { getProfile, getProfileForMatching } from "./profile";
import { takeLlmCall } from "./rag";
import { todayInDhaka } from "./today";

// Not technical: shown in their own group, never in the learning plan.
export const SOFT_SKILLS = new Set(["Communication", "Leadership", "Teamwork", "Problem Solving", "English", "Bangla"]);

const TARGET_JOBS = 60; // how many of the closest jobs count as "your target jobs"
const MIN_JOBS = 2; // a skill asked by only 1 job is noise
const EXAMPLES = 3;

export type GapJob = { id: number; title: string; company: string; skills: string[] };
export type SkillCount = {
  skill: string;
  jobs: number;
  percent: number;
  examples: { id: number; title: string; company: string }[];
};
export type SkillGap = {
  jobsAnalyzed: number;
  basedOnCv: boolean; // false = no CV yet, all open jobs were used
  mySkills: string[];
  gaps: SkillCount[]; // technical skills you don't have, most asked first
  strengths: SkillCount[]; // skills you have that jobs ask for
  softSkills: (SkillCount & { have: boolean })[];
};

// "Node.js", "NodeJS", "node js" are the same skill
export function skillKey(skill: string): string {
  return skill.toLowerCase().replace(/[^a-z0-9+#]/g, "");
}

export function computeSkillGap(targetJobs: GapJob[], mySkills: string[], basedOnCv: boolean): SkillGap {
  const mine = new Set(mySkills.map(skillKey));
  const counts = new Map<string, SkillCount>();
  for (const job of targetJobs) {
    for (const skill of new Set(job.skills)) {
      const entry = counts.get(skill) ?? { skill, jobs: 0, percent: 0, examples: [] };
      entry.jobs++;
      if (entry.examples.length < EXAMPLES) entry.examples.push({ id: job.id, title: job.title, company: job.company });
      counts.set(skill, entry);
    }
  }
  const total = targetJobs.length;
  const sorted = [...counts.values()]
    .filter((c) => c.jobs >= MIN_JOBS || total < 10)
    .map((c) => ({ ...c, percent: Math.round((c.jobs / Math.max(total, 1)) * 100) }))
    .sort((a, b) => b.jobs - a.jobs || a.skill.localeCompare(b.skill));

  const technical = sorted.filter((c) => !SOFT_SKILLS.has(c.skill));
  return {
    jobsAnalyzed: total,
    basedOnCv,
    mySkills,
    gaps: technical.filter((c) => !mine.has(skillKey(c.skill))),
    strengths: technical.filter((c) => mine.has(skillKey(c.skill))),
    softSkills: sorted.filter((c) => SOFT_SKILLS.has(c.skill)).map((c) => ({ ...c, have: mine.has(skillKey(c.skill)) })),
  };
}

async function loadTargetJobs(userId: number): Promise<{ jobs: GapJob[]; basedOnCv: boolean }> {
  const matching = await getProfileForMatching(userId);
  const open = and(
    eq(jobs.status, "open"),
    or(isNull(jobs.deadline), gte(jobs.deadline, todayInDhaka)),
    isNotNull(jobs.skills)
  );
  const columns = { id: jobs.id, title: jobs.title, company: jobs.company, skills: jobs.skills };
  if (matching?.embedding) {
    const rows = await db
      .select(columns)
      .from(jobs)
      .where(and(open, isNotNull(jobs.embedding)))
      .orderBy(sql`${jobs.embedding} <=> ${JSON.stringify(matching.embedding)}::vector`)
      .limit(TARGET_JOBS);
    return { jobs: rows.map((r) => ({ ...r, skills: r.skills ?? [] })), basedOnCv: true };
  }
  const rows = await db.select(columns).from(jobs).where(open).limit(300);
  return { jobs: rows.map((r) => ({ ...r, skills: r.skills ?? [] })), basedOnCv: false };
}

// Every skill these jobs ask for, once each.
export async function findJobSkills(jobIds: number[]): Promise<string[]> {
  if (!jobIds.length) return [];
  const rows = await db.select({ skills: jobs.skills }).from(jobs).where(inArray(jobs.id, jobIds));
  return [...new Set(rows.flatMap((r) => r.skills ?? []))];
}

export async function skillGapFor(userId: number): Promise<SkillGap> {
  const [{ jobs: target, basedOnCv }, profile] = await Promise.all([loadTargetJobs(userId), getProfile(userId)]);
  return computeSkillGap(target, profile?.skills ?? [], basedOnCv);
}

// ---------- AI learning plan for the top gaps ----------
const planCache = new Map<string, { text: string; model: string }>();

export async function learningPlanFor(userId: number) {
  const [gap, profile] = await Promise.all([skillGapFor(userId), getProfile(userId)]);
  if (gap.gaps.length === 0) {
    throw new AiServiceError("No skill gaps found in your target jobs, so there's nothing to plan.", 400);
  }
  const gaps = gap.gaps.slice(0, 12).map(({ skill, jobs: count, percent }) => ({ skill, jobs: count, percent }));
  const llmProfile: LlmProfile = profile
    ? { skills: profile.skills, experienceYears: profile.experienceYears, education: profile.education, summary: profile.summary }
    : null;

  const key = createHash("sha256").update(JSON.stringify([gaps, gap.jobsAnalyzed, llmProfile])).digest("hex");
  const cached = planCache.get(key);
  if (cached) return { ...cached, cached: true };

  takeLlmCall(userId);
  const result = await learningPlan(gaps, llmProfile, gap.jobsAnalyzed);
  if (planCache.size >= 50) planCache.delete(planCache.keys().next().value!);
  planCache.set(key, result);
  return { ...result, cached: false };
}
