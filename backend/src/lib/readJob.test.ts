import { describe, expect, it } from "vitest";
import { readJob } from "./matchForUser";
import { containsKeyword } from "./matching";

const job = {
  id: 1, title: "Software Engineer", description: "Needs 3 years of experience.", deadline: null,
  location: "Dhaka", jobType: "Full-time", category: "Private", salaryMin: null, salaryMax: null,
};

describe("readJob", () => {
  it("reads a job once, and again when its text changes", () => {
    const first = readJob(job);
    expect(first.fieldId).toBe("software");
    expect(first.requirements.minExperienceYears).toBe(3);
    expect(readJob({ ...job })).toBe(first);
    expect(readJob({ ...job, description: "Needs 5 years of experience." }).requirements.minExperienceYears).toBe(5);
    expect(readJob({ ...job, id: 2, title: "Accounts Officer" }).fieldId).toBe("accounting");
  });
});

describe("containsKeyword remembers its pattern without mixing up texts", () => {
  it("whole words, whatever the order of the questions", () => {
    expect(containsKeyword("JavaScript developer", "java")).toBe(false);
    expect(containsKeyword("Java developer", "Java")).toBe(true);
    expect(containsKeyword("JavaScript developer", "java")).toBe(false);
    expect(containsKeyword("ASP.NET and C++", "c++")).toBe(true);
    expect(containsKeyword("ASP.NET and C++", ".net")).toBe(true);
    expect(containsKeyword("ঢাকায় শিক্ষক নিয়োগ", "শিক্ষক")).toBe(true);
  });
});
