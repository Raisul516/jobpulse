import { afterEach, describe, expect, it, vi } from "vitest";
import { detectPlatform } from ".";
import { himalayas, himalayasToJob } from "./himalayas";
import { fitsBangladesh, isTooOld } from "./keep";
import { toExtracted } from "./run";

describe("fitsBangladesh", () => {
  it.each([
    ["Dhaka", false, true],
    ["Dhaka, Bangladesh", true, true],
    ["Remote: Bangladesh", false, true],
    ["Chittagong", false, true],
    ["", false, true], // unknown: the user decides
    ["Remote", true, true],
    ["Remote, Worldwide", false, true],
    ["Anywhere in the world", true, true],
    ["Minnesota", false, false],
    ["Mountain View, CA", true, false],
    ["San Francisco Bay Area or Remote", true, false],
    ["United States", true, false],
  ])("%s (remote: %s) -> %s", (locationText, remote, expected) => {
    expect(fitsBangladesh({ locationText, remote })).toBe(expected);
  });
});

it("drops postings older than a year, keeps undated ones", () => {
  const now = Date.parse("2026-12-12");
  expect(isTooOld("2015-02-24", now)).toBe(true);
  expect(isTooOld("2026-04-08", now)).toBe(false);
  expect(isTooOld(undefined, now)).toBe(false);
  expect(isTooOld("not a date", now)).toBe(false);
});

describe("Himalayas", () => {
  afterEach(() => vi.unstubAllGlobals());

  const job = {
    title: "Junior Full-Stack Developer",
    companyName: "Acme Apps",
    employmentType: "Full Time",
    minSalary: 30000,
    maxSalary: 40000,
    salaryPeriod: "annual",
    currency: "USD",
    locationRestrictions: [],
    description: "<p>Build apps.</p><p>Salary: 3,000 - 4,000 per month</p>",
    pubDate: 1796601600,
    expiryDate: 4102444800,
    applicationLink: "https://himalayas.app/companies/acme/jobs/junior?utm_source=api",
    guid: "https://himalayas.app/companies/acme/jobs/junior",
  };

  it("recognises its links", () => {
    expect(detectPlatform("https://himalayas.app/jobs")).toEqual({ adapter: "himalayas", key: "BD-entry" });
    expect(detectPlatform("https://himalayas.app.evil.example/")).toBeNull();
  });

  it("keeps their apply link unchanged and never reads foreign pay as taka", () => {
    const e = toExtracted(himalayasToJob(job), { name: "Himalayas (remote jobs)", defaultCategory: "Private" });
    expect(e.applyUrl?.value).toBe(job.applicationLink);
    expect(e.location?.value).toBe("Remote");
    expect(e.company?.value).toBe("Acme Apps");
    expect(e.salaryMin).toBeUndefined();
    expect(e.description?.value).toContain("Salary: USD 30,000 - 40,000 (annual)");
    expect(e.description?.value).toContain("open to: anyone, worldwide");
  });

  it("reads every page, without repeats, expired or 18+ jobs", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const pages = [[job, { ...job, guid: "g2", expiryDate: 1 }, { ...job, guid: "g3", title: "Chat Specialist (18+)" }], [{ ...job, guid: "g4" }], []];
    const fetchMock = vi.fn(async (url: string) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(JSON.stringify({ jobs: pages[page - 1] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = himalayas.fetchJobs("BD-entry", new Set());
    await vi.runAllTimersAsync();
    expect((await run).map((j) => j.externalId)).toEqual([job.guid, "g4"]);
    expect(fetchMock.mock.calls.every(([url]) => url.includes("country=BD"))).toBe(true);
    vi.useRealTimers();
  });
});
