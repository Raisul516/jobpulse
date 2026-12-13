"use client";

import { Loader2, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { daysLeft } from "./components/DeadlineBadge";
import JobCard, { JOB_LIST } from "./components/JobCard";
import JobDetailView from "./components/JobDetailView";
import { apiFetch } from "./lib/api";
import { FieldsResponse, getFields } from "./lib/fields";
import { saveJob, unsaveJob } from "./lib/saved";
import { Job } from "./types/job";

const PAGE_SIZE = 30;

// useSearchParams() reads filters from the address (e.g. a notification opens "/?sort=best-match").
// Next.js wants it inside a <Suspense> boundary; the skeleton shows for the split second before.
export default function Home() {
  return (
    <Suspense fallback={<JobsSkeleton />}>
      <JobsPage />
    </Suspense>
  );
}

const SORTS = [
  { id: "best-match", label: "Best match" },
  { id: "newest", label: "Newest" },
  { id: "deadline", label: "Deadline" },
  { id: "salary-high", label: "Salary" },
];

function ListSkeleton() {
  return (
    <div className="card divide-y lg:max-w-[27rem]">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex animate-pulse gap-3 px-4 py-4">
          <div className="size-10 rounded-lg bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-muted" />
            <div className="h-3 w-1/2 rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function JobsSkeleton() {
  return (
    <main className="page">
      <ListSkeleton />
    </main>
  );
}

type View = "all" | "matches" | "eligible" | "closing";

const VIEW_FILTERS: Record<View, (job: Job) => boolean> = {
  all: () => true,
  matches: (j) => Boolean(j.match?.isMatch),
  eligible: (j) => j.match?.eligibility?.status === "pass",
  closing: (j) => {
    if (!j.deadline) return false;
    const d = daysLeft(j.deadline);
    return d >= 0 && d <= 7;
  },
};

const VIEW_TITLES: Record<View, string> = {
  all: "Find jobs",
  matches: "My matches",
  eligible: "Jobs you're eligible for",
  closing: "Closing this week",
};

type StatProps = { label: string; value: string | number; warn?: boolean; active: boolean; onClick: () => void; disabled?: boolean };

function Stat({ label, value, warn = false, active, onClick, disabled = false }: StatProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "card px-3 py-2.5 text-left transition-colors hover:bg-accent/60 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 sm:py-3",
        active && "border-primary ring-1 ring-primary"
      )}
    >
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className={cn("mt-0.5 block text-xl font-semibold tabular-nums sm:mt-1 sm:text-2xl", warn && "text-warning")}>{value}</span>
    </button>
  );
}

function JobsPage() {
  const query = useSearchParams();
  const [search, setSearch] = useState(() => query.get("search") ?? "");
  const [location, setLocation] = useState(() => query.get("location") ?? "All");
  const [jobType, setJobType] = useState(() => query.get("jobType") ?? "All");
  const [category, setCategory] = useState(() => query.get("category") ?? "All");
  const [field, setField] = useState(() => query.get("field") ?? "All"); // a field id, or "mine"
  const [fields, setFields] = useState<FieldsResponse | null>(null);
  // Best match first, so the jobs that suit you are on top. Without a CV or preferences it's the same as newest first.
  const [sort, setSort] = useState(() => query.get("sort") ?? "best-match");
  // Which quick view the number boxes show (all / matches / eligible / closing this week). It is part of the
  // address, so the menu's "My matches" link (/?matchesOnly=true) and this page always agree.
  const router = useRouter();
  const pathname = usePathname();
  const view: View = query.get("matchesOnly") === "true" ? "matches" : query.get("show") === "eligible" ? "eligible" : query.get("show") === "closing" ? "closing" : "all";
  function setView(next: View) {
    const q = new URLSearchParams(query.toString());
    q.delete("matchesOnly");
    q.delete("show");
    if (next === "matches") q.set("matchesOnly", "true");
    else if (next !== "all") q.set("show", next);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  // the job open in the side pane (computer); the first job until you pick one
  const [picked, setSelected] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locations, setLocations] = useState<string[]>([]);
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [reloadKey, setReloadKey] = useState(0);
  // The last finished request: which URL it was for, and what came back.
  const [result, setResult] = useState<{ key: string; jobs: Job[]; error: string; hasPreferences: boolean } | null>(null);
  // How many jobs are on screen. Belongs to one request, so a new search or filter starts from the top again.
  const [shown, setShown] = useState({ key: "", count: PAGE_SIZE });
  const [busyJobId, setBusyJobId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState("");

  // Build the request URL from the current filters (plain calculation, no state needed).
  const params = new URLSearchParams();
  if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
  if (location !== "All") params.set("location", location);
  if (jobType !== "All") params.set("jobType", jobType);
  if (category !== "All") params.set("category", category);
  if (field !== "All") params.set("field", field);
  params.set("sort", sort);
  const requestPath = `/api/jobs?${params.toString()}`;
  const requestKey = `${requestPath}#${reloadKey}`; // reloadKey forces a retry with the same URL

  // "Loading" = the last finished request isn't the one we want now.
  const loading = result?.key !== requestKey;
  const allJobs = result?.jobs ?? [];
  const jobs = allJobs.filter(VIEW_FILTERS[view]);
  const shownCount = shown.key === result?.key ? shown.count : PAGE_SIZE;
  const error = loading ? "" : result.error;
  // Keep the last known answer while a new request loads, so the hint doesn't flicker.
  const hasPreferences = result?.hasPreferences ?? true;

  // Load the location list once, from the jobs that actually exist.
  useEffect(() => {
    apiFetch("/api/jobs/locations")
      .then((response) => (response.ok ? response.json() : { locations: [] }))
      .then((body: { locations: string[] }) => setLocations(body.locations))
      .catch(() => setLocations([]));
  }, [reloadKey]);

  // Career fields, for the menu and the "Suggested for you" chips. The page works without them.
  useEffect(() => {
    getFields()
      .then(setFields)
      .catch(() => setFields(null));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();

    apiFetch(requestPath, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Request failed (${response.status})`);
        }
        return response.json() as Promise<{ jobs: Job[]; count: number; hasPreferences: boolean }>;
      })
      .then((body) => {
        setResult({ key: requestKey, jobs: body.jobs, error: "", hasPreferences: body.hasPreferences });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResult({
          key: requestKey,
          hasPreferences: true,
          jobs: [],
          error: "Could not load jobs. Start the backend with npm run dev in the backend folder.",
        });
      });

    return () => controller.abort();
  }, [requestPath, requestKey]);

  // Save / unsave a job, then update just that card (no need to reload the whole list).
  async function toggleSave(job: Job) {
    setBusyJobId(job.id);
    setSaveError("");
    try {
      const nowSaved = job.savedStatus === null;
      if (nowSaved) await saveJob(job.id);
      else await unsaveJob(job.id);
      setResult((old) =>
        old && {
          ...old,
          jobs: old.jobs.map((j) => (j.id === job.id ? { ...j, savedStatus: nowSaved ? "saved" : null } : j)),
        }
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save the job.");
    } finally {
      setBusyJobId(null);
    }
  }

  function markSaved(jobId: number, status: Job["savedStatus"]) {
    setResult((old) => old && { ...old, jobs: old.jobs.map((j) => (j.id === jobId ? { ...j, savedStatus: status } : j)) });
  }

  function clearFilters() {
    setSearch("");
    setLocation("All");
    setJobType("All");
    setCategory("All");
    setField("All");
    setView("all");
  }

  const showInitialLoading = loading && allJobs.length === 0 && !error;
  const count = (v: View) => (showInitialLoading ? "…" : allJobs.filter(VIEW_FILTERS[v]).length);
  const closingSoon = allJobs.filter(VIEW_FILTERS.closing).length;
  const selectedId = picked !== null && jobs.some((j) => j.id === picked) ? picked : (jobs[0]?.id ?? null);
  const activeFilterCount = [location !== "All", jobType !== "All", category !== "All", field !== "All"].filter(Boolean).length;
  const filtersActive = search || location !== "All" || jobType !== "All" || category !== "All" || field !== "All" || view !== "all";
  // in the order of "active": strongest in your CV first
  const myFields = fields?.active.flatMap((id) => fields.all.find((f) => f.id === id) ?? []) ?? [];

  return (
    <main className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col gap-5 px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{VIEW_TITLES[view]}</h1>
          <p className="page-sub">Jobs from your sources, sorted by how well they fit your CV.</p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            placeholder="Search title or company"
            aria-label="Search by job title or company"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {/* Each box is also a button: click to see only those jobs, click again (or "All jobs") to see everything */}
        <Stat label={search || activeFilterCount ? "Jobs found" : "All jobs"} value={count("all")} active={view === "all"} onClick={() => setView("all")} />
        <Stat label="Match you" value={count("matches")} active={view === "matches"} onClick={() => setView(view === "matches" ? "all" : "matches")} disabled={!hasPreferences} />
        <Stat label="You're eligible for" value={count("eligible")} active={view === "eligible"} onClick={() => setView(view === "eligible" ? "all" : "eligible")} disabled={!hasPreferences} />
        <Stat label="Deadline this week" value={count("closing")} warn={closingSoon > 0} active={view === "closing"} onClick={() => setView(view === "closing" ? "all" : "closing")} />
      </div>

      {!hasPreferences ? (
        <div className="alert alert-info">
          Upload your CV or tell JobPulse what you&apos;re looking for to see a match score on every job.{" "}
          <Link href="/profile" className="link">
            Upload CV
          </Link>{" "}
          ·{" "}
          <Link href="/preferences" className="link">
            Set preferences
          </Link>
        </div>
      ) : null}

      {/* ----- sort and filters ----- */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-9 items-center rounded-lg bg-muted p-1 text-muted-foreground" role="group" aria-label="Sort">
            {SORTS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={sort === s.id}
                onClick={() => setSort(s.id)}
                className={cn(
                  "h-7 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  sort === s.id ? "bg-background text-foreground shadow-sm dark:bg-input/30" : "hover:text-foreground"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          {/* phones: the filters fold away behind one button */}
          <button type="button" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} className={cn("chip sm:hidden", filtersOpen && "bg-accent")}>
            <SlidersHorizontal className="mr-1.5 size-3.5" aria-hidden />
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
          </button>
          {loading && !showInitialLoading ? (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> Updating…
            </span>
          ) : null}
        </div>

        <div className={cn("flex-wrap items-center gap-2", filtersOpen ? "flex" : "hidden sm:flex")}>
          {myFields.length ? (
            <>
              <span className="contents" role="group" aria-label="Suggested for you">
              {myFields.length > 1 ? (
                <button type="button" aria-pressed={field === "mine"} onClick={() => setField(field === "mine" ? "All" : "mine")} className={cn("chip", field === "mine" && "chip-active")}>
                  {fields?.chosen ? "My fields" : "Fields from my CV"}
                </button>
              ) : null}
              {myFields.map((f) => (
                <button key={f.id} type="button" aria-pressed={field === f.id} onClick={() => setField(field === f.id ? "All" : f.id)} className={cn("chip", field === f.id && "chip-active")}>
                  {f.label}
                </button>
              ))}
              </span>
              <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden />
            </>
          ) : null}
          <select value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location" className="input h-8 w-auto max-w-44">
            <option value="All">Any location</option>
            {locations.map((place) => (
              <option key={place} value={place}>
                {place}
              </option>
            ))}
          </select>
          <select value={field} onChange={(e) => setField(e.target.value)} aria-label="Career field" className="input h-8 w-auto max-w-52">
            <option value="All">Any career field</option>
            {myFields.length ? <option value="mine">My fields</option> : null}
            {fields?.all.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="input h-8 w-auto">
            <option value="All">Any category</option>
            <option value="Government">Government</option>
            <option value="Private">Private</option>
            <option value="Bank">Bank</option>
            <option value="NGO">NGO</option>
            <option value="Internship">Internship</option>
          </select>
          <select value={jobType} onChange={(e) => setJobType(e.target.value)} aria-label="Job type" className="input h-8 w-auto">
            <option value="All">Any job type</option>
            <option value="Full-time">Full-time</option>
            <option value="Part-time">Part-time</option>
            <option value="Internship">Internship</option>
            <option value="Contract">Contract</option>
          </select>
          {filtersActive ? (
            <button type="button" onClick={clearFilters} className="btn btn-ghost btn-sm text-muted-foreground">
              <X className="size-4" aria-hidden /> Clear
            </button>
          ) : null}
        </div>
      </div>

      {saveError ? <p className="alert alert-error">{saveError}</p> : null}

      {error ? (
        <div className="alert alert-error flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="btn btn-secondary btn-sm">
            Try again
          </button>
        </div>
      ) : null}

      {showInitialLoading ? <ListSkeleton /> : null}

      {!error && !showInitialLoading ? (
        jobs.length > 0 ? (
          // computer: the list on the left, the chosen job on the right. Phone: just the list.
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
            <div className="space-y-3">
              <div className={JOB_LIST}>
                {jobs.slice(0, shownCount).map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    onToggleSave={toggleSave}
                    busy={busyJobId === job.id}
                    selected={job.id === selectedId}
                    onSelect={(j) => setSelected(j.id)}
                  />
                ))}
              </div>
              {jobs.length > shownCount ? (
                <div className="flex flex-col items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShown({ key: result?.key ?? "", count: shownCount + PAGE_SIZE })}
                    className="btn btn-secondary btn-sm"
                  >
                    Show {Math.min(PAGE_SIZE, jobs.length - shownCount)} more
                  </button>
                  <p className="hint">
                    Showing {shownCount} of {jobs.length} jobs
                  </p>
                </div>
              ) : null}
            </div>

            <aside className="sticky top-6 hidden max-h-[calc(100svh-3rem)] overflow-y-auto rounded-xl border bg-card p-5 lg:block" aria-label="Selected job">
              {selectedId !== null ? <JobDetailView id={selectedId} embedded onSavedChange={markSaved} /> : null}
            </aside>
          </div>
        ) : (
          <div className="card flex flex-col items-center gap-3 p-10 text-center">
            <SearchX className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">No jobs found</p>
            <p className="text-sm text-muted-foreground">Try a different search, or clear a filter.</p>
            {filtersActive ? (
              <button type="button" onClick={clearFilters} className="btn btn-secondary btn-sm">
                Clear filters
              </button>
            ) : null}
          </div>
        )
      ) : null}
    </main>
  );
}
