import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getJson } from "./http";
import { smartRecruiters } from "./smartrecruiters";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const posting = (id: string, place: string) => ({
  id,
  name: `Job ${id}`,
  releasedDate: new Date().toISOString(),
  location: { fullLocation: place, remote: false },
});

// Plays the SmartRecruiters API for a company with these postings
function serve(postings: ReturnType<typeof posting>[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (link: string) => {
    calls.push(link);
    const url = new URL(link);
    const id = url.pathname.split("/postings/")[1];
    if (id) return new Response(JSON.stringify(postings.find((p) => p.id === id)));
    const all = url.searchParams.get("country") === "bd" ? postings.filter((p) => p.location.fullLocation.endsWith("Bangladesh")) : postings;
    const offset = Number(url.searchParams.get("offset"));
    return new Response(JSON.stringify({ totalFound: all.length, content: all.slice(offset, offset + 100) }));
  });
  return calls;
}

async function collect(bangladeshOnly: boolean) {
  const run = smartRecruiters.fetchJobs("Acme", new Set(), { bangladeshOnly });
  await vi.runAllTimersAsync();
  return (await run).map((j) => j.externalId);
}

describe("SmartRecruiters, skipping jobs abroad", () => {
  it("asks a big international company for its Bangladesh jobs only", async () => {
    const abroad = Array.from({ length: 600 }, (_, i) => posting(`a${i}`, "Berlin, Germany"));
    const calls = serve([...abroad, posting("bd1", "Dhaka, Bangladesh"), posting("bd2", "Khulna, Bangladesh")]);
    expect(await collect(true)).toEqual(["bd1", "bd2"]);
    expect(calls).toHaveLength(4); // first look, Bangladesh list, two job pages
  });

  it("doesn't download jobs abroad from a small company either", async () => {
    const calls = serve([posting("a1", "Berlin, Germany"), posting("bd1", "Dhaka, Bangladesh")]);
    expect(await collect(true)).toEqual(["bd1"]);
    expect(calls).toHaveLength(2);
  });

  it("reads everything when jobs abroad are wanted", async () => {
    serve([posting("a1", "Berlin, Germany"), posting("bd1", "Dhaka, Bangladesh")]);
    expect(await collect(false)).toEqual(["a1", "bd1"]);
  });
});

describe("getJson when the platform says 'too many requests'", () => {
  it("waits and tries once more, then gives up", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 429, headers: { "Retry-After": "5" } }));
    vi.stubGlobal("fetch", fetchMock);
    const run = expect(getJson("https://api.example/jobs")).rejects.toThrow("429");
    await vi.runAllTimersAsync();
    await run;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
