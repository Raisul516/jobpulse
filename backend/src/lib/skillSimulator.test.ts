import { describe, expect, it } from "vitest";
import type { Eligibility } from "./eligibility";
import { MatchableJob, matchJob, Preferences } from "./matching";
import { blocker, improveJob, rankSkills, simulate } from "./skillSimulator";

const prefs: Preferences = {
  keywords: [],
  excludeKeywords: [],
  categories: [],
  jobTypes: [],
  locations: [],
  minSalary: null,
  matchThreshold: 70,
};

// Real scoring (matchJob), so these tests break if the simulator and the job list ever disagree.
// CV skills: React. Similarity 0.4 -> 50%. In one of your fields.
function entry(
  id: number,
  description: string,
  opts: { location?: string; needsYears?: number; eligibility?: Eligibility; similarity?: number } = {}
) {
  const job: MatchableJob & { id: number; company: string } = {
    id,
    title: `Job ${id}`,
    company: "Co",
    description,
    location: opts.location ?? "Dhaka",
    jobType: "Full-time",
    category: "Private",
    salaryMin: null,
    salaryMax: null,
  };
  const scoreWith = (whatIf: { skills: string[]; years: number }) =>
    matchJob(
      job,
      { ...prefs, locations: ["Dhaka"] },
      {
        skills: ["React", ...whatIf.skills],
        similarity: opts.similarity ?? 0.4,
        eligibility: opts.eligibility,
        experience: { min: opts.needsYears, yours: whatIf.years },
      },
      { label: "Software", inYours: true, fromCv: true }
    );
  return { job, scoreWith, now: scoreWith({ skills: [], years: 0 }) };
}

describe("simulate", () => {
  it("shows a job that becomes a match, with the score before and after", () => {
    const r = simulate([entry(1, "React and Docker")], { skills: ["Docker"], years: 0 }, 70);
    // (0.35*50 + 0.25*55 + 0.3*100) / 0.9 = 68 -> one more skill (70 instead of 55) = 72
    expect(r.newMatches).toEqual([
      { id: 1, title: "Job 1", company: "Co", before: 68, after: 72, adds: ["Docker"], blockedBy: null },
    ]);
    expect(r.stronger).toEqual([]);
    expect(r.stillNot).toEqual([]);
  });

  it("keeps jobs that already match apart", () => {
    const r = simulate([entry(1, "React and Docker", { similarity: 0.5 })], { skills: ["Docker"], years: 0 }, 70);
    expect(r.newMatches).toEqual([]);
    expect(r.stronger).toHaveLength(1);
  });

  it("ignores jobs that don't mention the skill, and lists only the skills a job mentions", () => {
    const r = simulate([entry(1, "React and Docker"), entry(2, "React only")], { skills: ["Docker", "AWS"], years: 0 }, 70);
    expect(r.newMatches.map((c) => c.id)).toEqual([1]);
    expect(r.newMatches[0].adds).toEqual(["Docker"]);
    expect(r.unchanged).toBe(0);
  });

  it("several skills add up", () => {
    const one = simulate([entry(1, "React, Docker, AWS")], { skills: ["Docker"], years: 0 }, 70).newMatches[0].after;
    const two = simulate([entry(1, "React, Docker, AWS")], { skills: ["Docker", "AWS"], years: 0 }, 70).newMatches[0].after;
    expect(two).toBeGreaterThan(one);
  });

  it("says why a job still isn't a match", () => {
    const fail: Eligibility = { status: "fail", checks: [{ requirement: "Age up to 24", status: "fail", reason: "You are 25" }] };
    const r = simulate(
      [
        entry(1, "React and Docker", { needsYears: 2 }),
        entry(2, "React and Docker", { location: "Sylhet" }),
        entry(3, "React and Docker", { eligibility: fail }),
        entry(4, "React and Docker", { similarity: 0.3 }),
      ],
      { skills: ["Docker"], years: 0 },
      70
    );
    expect(r.newMatches).toEqual([]);
    const why = new Map(r.stillNot.map((c) => [c.id, c.blockedBy?.text]));
    expect(why.get(1)).toContain("Needs 2 years+ experience");
    expect(why.get(2)).toContain("Sylhet");
    expect(why.get(3)).toBe("Age up to 24: You are 25");
    expect(why.get(4)).toBe("Below your 70% threshold");
  });

  it("more experience alone can open a job, even one that mentions no chosen skill", () => {
    const jobs = [entry(1, "React", { needsYears: 1, similarity: 0.5 }), entry(2, "React", { needsYears: 3, similarity: 0.5 })];
    const r = simulate(jobs, { skills: [], years: 1 }, 70);
    expect(r.newMatches.map((c) => c.id)).toEqual([1]);
    expect(r.newMatches[0]).toMatchObject({ adds: [], blockedBy: null });
    expect(r.stillNot.map((c) => c.id)).toEqual([2]); // still 2 years short
  });

  it("counts jobs whose score is already full for skills as unchanged", () => {
    const full = entry(1, "React and Docker");
    const r = simulate([{ ...full, scoreWith: () => full.now }], { skills: ["Docker"], years: 0 }, 70);
    expect(r.unchanged).toBe(1);
    expect(r.newMatches).toEqual([]);
  });
});

describe("blocker", () => {
  it("names the kind of reason, experience before other requirements", () => {
    const fail: Eligibility = { status: "fail", checks: [{ requirement: "Masters degree", status: "fail", reason: "Bachelor" }] };
    const kind = (e: ReturnType<typeof entry>) => blocker(e.now, 70).kind;
    expect(kind(entry(1, "React", { needsYears: 3, eligibility: fail }))).toBe("experience");
    expect(kind(entry(2, "React", { eligibility: fail }))).toBe("requirement");
    expect(kind(entry(3, "React", { location: "Sylhet", needsYears: 3 }))).toBe("filters");
    expect(kind(entry(4, "React", { similarity: 0.3 }))).toBe("score");
  });
});

describe("improveJob", () => {
  it("shows one skill, all skills, and how many are enough", () => {
    // similarity 0.35 -> 38%: 63% now, about 4 points per skill
    const r = improveJob(entry(1, "React, Docker, AWS", { similarity: 0.35 }), ["AWS", "Docker", "COBOL"], 0, 70);
    expect(r.skills).toEqual(["AWS", "Docker"]); // the job doesn't mention COBOL
    expect(r.now).toEqual({ score: 63, isMatch: false });
    expect(r.oneSkill).toEqual({ score: 68, isMatch: false });
    expect(r.allSkills).toEqual({ score: 72, isMatch: true });
    expect(r.enough).toBe(2);
    expect(r.experience).toBeNull();
    expect(r.blockedBy).toBeNull();
  });

  it("shows experience apart, and skills on top of it", () => {
    const r = improveJob(entry(1, "React and Docker", { needsYears: 2, similarity: 0.4 }), ["Docker"], 2, 70);
    expect(r.enough).toBeNull();
    expect(r.experience).toEqual({ years: 2, score: 68, isMatch: false });
    expect(r.both).toEqual({ score: 72, isMatch: true });
    expect(r.blockedBy).toBeNull();
  });

  it("says what's still in the way when nothing here is enough", () => {
    const fail: Eligibility = { status: "fail", checks: [{ requirement: "Masters degree", status: "fail", reason: "Bachelor" }] };
    const r = improveJob(entry(1, "React and Docker", { eligibility: fail }), ["Docker"], 0, 70);
    expect(r.enough).toBeNull();
    expect(r.blockedBy).toEqual({ kind: "requirement", text: "Masters degree: Bachelor" });
  });

  it("has nothing to offer when no skill is missing", () => {
    const r = improveJob(entry(1, "React", { similarity: 0.3 }), [], 0, 70);
    expect(r).toMatchObject({ skills: [], oneSkill: null, allSkills: null, experience: null, both: null, enough: null });
    expect(r.blockedBy?.kind).toBe("score");
  });
});

describe("rankSkills", () => {
  it("puts the skill that opens most jobs first, not the one asked most", () => {
    const jobs = [
      entry(1, "React and Docker"),
      entry(2, "React and Kubernetes", { needsYears: 5 }),
      entry(3, "React and Kubernetes", { needsYears: 5 }),
    ];
    const ranked = rankSkills(jobs, ["Kubernetes", "Docker", "COBOL"], 70);
    expect(ranked.map((o) => o.skill)).toEqual(["Docker", "Kubernetes"]); // nobody asks for COBOL
    expect(ranked[0]).toMatchObject({ jobs: 1, newMatches: 1, raised: 1 });
    expect(ranked[1]).toMatchObject({ jobs: 2, newMatches: 0 });
  });

  it("points on a job blocked by something else don't push a skill up", () => {
    const fail: Eligibility = { status: "fail", checks: [{ requirement: "Business degree", status: "fail", reason: "CSE" }] };
    const jobs = [entry(1, "React and Marketing", { eligibility: fail }), entry(2, "React and Jira", { similarity: 0.3 })];
    expect(rankSkills(jobs, ["Marketing", "Jira"], 70).map((o) => o.skill)).toEqual(["Jira", "Marketing"]);
  });
});
