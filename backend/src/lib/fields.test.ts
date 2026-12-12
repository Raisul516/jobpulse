import { describe, expect, it } from "vitest";
import { EVAL_JOBS } from "../eval/dataset";
import { bdjobsCategoriesFor, detectCvFields, detectJobField, FieldId } from "./fields";
import { matchJob, Preferences } from "./matching";
import { activeFields } from "./userFields";

// The field a person would put each of the 40 labelled jobs in (null = none of ours)
const EXPECTED: Record<string, FieldId | null> = {
  "Junior React Developer": "software", "Frontend Engineer (Vue/React)": "software", "Backend Developer (Node.js)": "software",
  "PHP Laravel Developer": "software", "Python Developer Intern": "software", "Machine Learning Engineer": "data_ai",
  "Data Analyst": "data_ai", "DevOps Engineer": "it_infra", "SQA Engineer": "qa", "Android Developer (Kotlin)": "mobile",
  "Flutter Mobile App Developer": "mobile", "WordPress Developer (Part-time)": "software", "Senior Officer (IT)": "it_infra",
  "Probationary Officer": "banking", "Cash Officer": "banking", "Monitoring & Evaluation Officer": "ngo",
  "Field Officer (Humanitarian Response)": "ngo", "IT Support Officer": "it_infra", "কম্পিউটার অপারেটর": "hr_admin",
  "সহকারী প্রোগ্রামার": "software", "অফিস সহায়ক": "hr_admin", "সহকারী শিক্ষক (Assistant Teacher)": "teaching",
  "Accounts Officer": "accounting", "HR Executive": "hr_admin", "Sales Executive (FMCG)": "sales",
  "Digital Marketing Executive": "marketing", "Bangla Content Writer": "marketing", "Graphic Designer": "design",
  "Call Center Agent": "customer", "Civil Engineer (Site)": "engineering", "Electrical Engineer": "engineering",
  "MERN Stack Intern": "software", "Network Engineer": "it_infra", "Medical Officer": "healthcare", "Senior Java Engineer": "software",
  "Lecturer, Department of CSE": "teaching", "IT Project Manager": "software", "Driver (Light Vehicle)": null,
  "Medical Promotion Officer (MPO)": "healthcare", Merchandiser: "garments",
};

describe("detectJobField", () => {
  it.each(EVAL_JOBS.map((j) => [j.title, j] as const))("%s", (title, job) => {
    expect(EXPECTED).toHaveProperty([title]);
    expect(detectJobField(job)).toBe(EXPECTED[title]);
  });

  it("uses the description when the title says nothing", () => {
    expect(detectJobField({ title: "Trainee", description: "Build REST APIs with Node.js and TypeScript." })).toBe("software");
  });
  it("one stray word in the description is not enough", () => {
    expect(detectJobField({ title: "Trainee", description: "Our hospital is growing." })).toBeNull();
  });
  it("falls back to the employer for banks and NGOs only", () => {
    expect(detectJobField({ title: "Officer", description: null, category: "Bank" })).toBe("banking");
    expect(detectJobField({ title: "Officer", description: null, category: "Private" })).toBeNull();
  });
});

const cse = { degree: "B.Sc. in Computer Science and Engineering", subject: null };

describe("detectCvFields", () => {
  it("finds software and AI in a full-stack + ML CV, strongest first, with evidence", () => {
    const fields = detectCvFields({
      skills: ["React", "Node.js", "Express.js", "PostgreSQL", "JavaScript", "PyTorch", "scikit-learn", "BERT", "Git"],
      education: [cse],
    });
    expect(fields.map((f) => f.id)).toEqual(["software", "data_ai"]);
    expect(fields[0].evidence).toContain("Express.js"); // as written in the CV
    expect(fields[1].evidence).toContain("PyTorch");
  });
  it("finds accounting from a BBA and Tally", () => {
    const fields = detectCvFields({ skills: ["Tally", "MS Excel"], education: [{ degree: "BBA", subject: "Accounting" }] });
    expect(fields.map((f) => f.id)).toEqual(["accounting"]);
  });
  it("a degree alone is enough", () => {
    expect(detectCvFields({ skills: [], education: [cse] }).map((f) => f.id)).toEqual(["software"]);
  });
  it("shared tools alone prove nothing", () => {
    expect(detectCvFields({ skills: ["Git", "Docker", "MS Excel", "MS Word", "Python"], education: [] })).toEqual([]);
  });
});

describe("activeFields", () => {
  const cv = { skills: ["React", "Node.js"], education: [] };
  it("follows the CV until you choose", () => {
    expect(activeFields(null, cv)).toEqual({ ids: ["software"], fromCv: true });
  });
  it("your own choice wins over the CV", () => {
    expect(activeFields(["teaching"], cv)).toEqual({ ids: ["teaching"], fromCv: false });
  });
  it("an empty choice means any field", () => {
    expect(activeFields([], cv).ids).toEqual([]);
  });
});

describe("fields in the match score", () => {
  const prefs: Preferences = {
    keywords: ["react"], excludeKeywords: [], categories: [], jobTypes: [], locations: [], minSalary: null, matchThreshold: 70,
  };
  const job = {
    title: "React Trainer", description: null, location: "Dhaka", jobType: "Full-time", category: "Private", salaryMin: null, salaryMax: null,
  };
  it("raises jobs in your field and lowers others, without hiding them", () => {
    const plain = matchJob(job, prefs);
    const inside = matchJob(job, prefs, undefined, { label: "Teaching", inYours: true, fromCv: false });
    const outside = matchJob(job, prefs, undefined, { label: "Teaching", inYours: false, fromCv: true });
    expect(inside.score).toBeGreaterThan(plain.score);
    expect(outside.score).toBeLessThan(plain.score);
    expect(outside.passesFilters).toBe(true);
    expect(outside.reasons.some((r) => !r.good && r.text.includes("not one of your fields"))).toBe(true);
  });
});

it("suggests bdjobs categories without repeats", () => {
  expect(bdjobsCategoriesFor(["software", "data_ai"])).toEqual([8]);
});
