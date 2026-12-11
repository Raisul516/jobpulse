import { afterEach, describe, expect, it, vi } from "vitest";
import { detectPlatform } from ".";
import { ashby } from "./ashby";
import { recruitee } from "./recruitee";
import { mapJobType } from "./run";
import { workable } from "./workable";

function serve(body: unknown) {
  const fetchMock = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("Workable, Ashby and Recruitee links", () => {
  it.each([
    ["https://apply.workable.com/acme/", "workable", "acme"],
    ["https://apply.workable.com/acme/j/ABC123/", "workable", "acme"],
    ["https://acme.workable.com/", "workable", "acme"],
    ["https://jobs.ashbyhq.com/acme", "ashby", "acme"],
    ["https://jobs.ashbyhq.com/acme/7458d4e9-da2e", "ashby", "acme"],
    ["https://acme.recruitee.com/", "recruitee", "acme"],
    ["https://acme.recruitee.com/o/backend-developer", "recruitee", "acme"],
  ])("%s", (link, adapter, key) => {
    expect(detectPlatform(link)).toEqual({ adapter, key });
  });

  it.each(["https://apply.workable.com/j/ABC123", "https://www.workable.com/pricing", "https://ashbyhq.com/", "https://recruitee.com.evil.example/"])(
    "rejects %s",
    (link) => expect(detectPlatform(link)).toBeNull()
  );
});

describe("Workable", () => {
  it("reads the public widget API", async () => {
    const fetchMock = serve({
      name: "Acme Ltd",
      jobs: [
        {
          title: "Backend Engineer",
          shortcode: "ABC123",
          employment_type: "Full-time",
          telecommuting: false,
          url: "https://apply.workable.com/j/ABC123",
          application_url: "https://apply.workable.com/j/ABC123/apply",
          published_on: "2026-12-01",
          locations: [{ city: "Dhaka", region: "Dhaka Division", country: "Bangladesh" }],
          experience: "Mid-Senior level",
          description: "<p>Build APIs with Node.js.</p>",
        },
      ],
    });
    const [job] = await workable.fetchJobs("acme", new Set());
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://apply.workable.com/api/v1/widget/accounts/acme?details=true");
    expect(job).toMatchObject({
      externalId: "ABC123",
      company: "Acme Ltd",
      locationText: "Dhaka, Dhaka Division, Bangladesh",
      applyUrl: "https://apply.workable.com/j/ABC123/apply",
      remote: false,
    });
    expect("descriptionText" in job && job.descriptionText).toContain("Build APIs with Node.js.");
  });
});

describe("Ashby", () => {
  it("reads listed postings only and names the job type", async () => {
    serve({
      jobs: [
        {
          id: "j1",
          title: "Data Analyst",
          location: "Dhaka",
          employmentType: "FullTime",
          isRemote: false,
          isListed: true,
          descriptionPlain: "Work with SQL.",
          publishedAt: "2026-12-02T10:00:00Z",
          jobUrl: "https://jobs.ashbyhq.com/acme/j1",
          applyUrl: "https://jobs.ashbyhq.com/acme/j1/application",
          secondaryLocations: [{ location: "Chattogram" }],
        },
        { id: "j2", title: "Hidden", isListed: false, jobUrl: "https://jobs.ashbyhq.com/acme/j2" },
      ],
    });
    const jobs = await ashby.fetchJobs("acme", new Set());
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ externalId: "j1", jobTypeText: "Full Time", locationText: "Dhaka" });
    expect("descriptionText" in jobs[0] && jobs[0].descriptionText).toContain("Also open in: Chattogram");
    expect(mapJobType("Full Time")).toBe("Full-time");
  });
});

describe("Recruitee", () => {
  it("reads offers with deadline, and keeps only BDT monthly salaries", async () => {
    serve({
      offers: [
        {
          id: 11,
          title: "QA Engineer",
          company_name: "Acme Ltd",
          description: "<p>Test our apps.</p>",
          requirements: "<ul><li>1 year experience</li></ul>",
          location: "Dhaka, Bangladesh",
          remote: false,
          employment_type_code: "fulltime_permanent",
          careers_url: "https://acme.recruitee.com/o/qa-engineer",
          careers_apply_url: "https://acme.recruitee.com/o/qa-engineer/c/new",
          published_at: "2026-12-09 10:27:30 UTC",
          close_at: "2026-12-31 23:59:00 UTC",
          status: "published",
          salary: { min: "40000", max: "60000", period: "month", currency: "BDT" },
        },
        {
          id: 12,
          title: "Engineer (EU)",
          careers_url: "https://acme.recruitee.com/o/eu",
          status: "published",
          salary: { min: 5000, max: 6000, period: "month", currency: "EUR" },
        },
      ],
    });
    const [qa, eu] = await recruitee.fetchJobs("acme", new Set());
    expect(qa).toMatchObject({ externalId: "11", deadline: "2026-12-31", salaryMin: 40000, salaryMax: 60000, jobTypeText: "fulltime permanent" });
    expect("descriptionText" in qa && qa.descriptionText).toContain("1 year experience");
    expect(eu).toMatchObject({ salaryMin: undefined, salaryMax: undefined });
    expect(mapJobType("fulltime permanent")).toBe("Full-time");
  });
});
