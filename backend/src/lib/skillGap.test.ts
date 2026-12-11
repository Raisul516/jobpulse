import { describe, expect, it } from "vitest";
import { computeSkillGap, GapJob, skillKey } from "./skillGap";

const job = (id: number, skills: string[]): GapJob => ({ id, title: `Job ${id}`, company: "Co", skills });

describe("skill gap", () => {
  const jobs = [
    job(1, ["React", "Docker", "Communication"]),
    job(2, ["React", "Docker", "AWS"]),
    job(3, ["React", "TypeScript", "Docker"]),
    job(4, ["Node.js", "AWS", "English"]),
  ];

  it("splits asked skills into gaps and strengths, most asked first", () => {
    const gap = computeSkillGap(jobs, ["react", "NodeJS"], true);
    expect(gap.jobsAnalyzed).toBe(4);
    expect(gap.gaps.map((g) => g.skill)).toEqual(["Docker", "AWS", "TypeScript"]);
    expect(gap.gaps[0]).toMatchObject({ jobs: 3, percent: 75 });
    expect(gap.strengths.map((s) => s.skill)).toEqual(["React", "Node.js"]);
  });

  it("keeps soft skills apart and marks which you have", () => {
    const gap = computeSkillGap(jobs, ["English"], true);
    expect(gap.gaps.some((g) => g.skill === "Communication")).toBe(false);
    expect(gap.softSkills).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ skill: "English", have: true }),
        expect.objectContaining({ skill: "Communication", have: false }),
      ])
    );
  });

  it("drops skills asked by only one job when there are many jobs", () => {
    const many = [...jobs, ...Array.from({ length: 8 }, (_, i) => job(10 + i, ["React"]))];
    const gap = computeSkillGap(many, [], true);
    expect(gap.gaps.map((g) => g.skill)).not.toContain("TypeScript");
    expect(gap.gaps[0].examples).toHaveLength(3);
  });

  it("counts a skill once per job and handles no jobs", () => {
    expect(computeSkillGap([job(1, ["Go", "Go"])], [], false).gaps[0].jobs).toBe(1);
    expect(computeSkillGap([], [], false)).toMatchObject({ jobsAnalyzed: 0, gaps: [], strengths: [] });
  });

  it("treats spelling variants as the same skill", () => {
    expect(skillKey("Node.js")).toBe(skillKey("node js"));
    expect(skillKey("C++")).not.toBe(skillKey("C#"));
  });
});
