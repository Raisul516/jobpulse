import { describe, expect, it } from "vitest";
import { himalayasToJob } from "../collectors/himalayas";
import { experienceText, foreignPay, jobFacts } from "./jobFacts";

const himalayas = (extra: object) =>
  himalayasToJob({ title: "Dev", companyName: "Acme", applicationLink: "https://x.test", guid: "https://himalayas.app/x", description: "<p>Hi</p>", ...extra })
    .descriptionText;

describe("foreignPay", () => {
  it("reads the pay line the Himalayas collector writes", () => {
    expect(foreignPay(himalayas({ minSalary: 31200, maxSalary: 41600, currency: "USD", salaryPeriod: "annual" }))).toBe("USD 31,200–41,600 / year");
    expect(foreignPay(himalayas({ minSalary: 1000, maxSalary: 1500, currency: "USD", salaryPeriod: "monthly" }))).toBe("USD 1,000–1,500 / month");
    expect(foreignPay(himalayas({ minSalary: 20, maxSalary: 20, currency: "EUR", salaryPeriod: "hourly" }))).toBe("EUR 20 / hour");
    expect(foreignPay(himalayas({ maxSalary: 50000, currency: null, salaryPeriod: "annual" }))).toBe("50,000 / year");
  });

  it("is null when no pay is stated, or only the job's own text mentions money", () => {
    expect(foreignPay(himalayas({ minSalary: null, maxSalary: null, currency: "USD" }))).toBeNull();
    expect(foreignPay("We offer a great salary: USD 50,000 (annual) plus bonus")).toBeNull();
    expect(foreignPay(null)).toBeNull();
  });
});

describe("experienceText", () => {
  it("says what the job asks for", () => {
    expect(experienceText({ minExperienceYears: 2 })).toBe("2+ years");
    expect(experienceText({ minExperienceYears: 1 })).toBe("1+ years");
    expect(experienceText({ minExperienceYears: 0, maxExperienceYears: 2 })).toBe("0–2 years");
    expect(experienceText({ minExperienceYears: 3, maxExperienceYears: 3 })).toBe("3 years");
    expect(experienceText({ minExperienceYears: 0.5 })).toBe("6+ months");
    expect(experienceText({ freshersWelcome: true })).toBe("Freshers welcome");
  });

  it("is null when nothing is stated", () => {
    expect(experienceText({})).toBeNull();
    expect(experienceText({ minExperienceYears: 0 })).toBeNull();
  });
});

describe("jobFacts", () => {
  it("leaves pay to the taka salary when the job has one", () => {
    const text = himalayas({ minSalary: 100, currency: "USD", salaryPeriod: "monthly" });
    expect(jobFacts(text, {}, true).pay).toBeNull();
    expect(jobFacts(text, {}, false).pay).toBe("USD 100 / month");
  });
});
