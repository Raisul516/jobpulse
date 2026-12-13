"use client";

// Everything JobPulse knows about one vacancy: why it fits you, eligibility, what would raise the score,
// AI help, the requirements it read, the full text and every site it was found on.
// Used on the job's own page (/jobs/[id]), and as a short summary in the side pane of the Jobs page (embedded):
// the pane shows the header, why it fits and eligibility, with "View full page" on top for everything else.
import { ArrowLeft, ArrowUpRight, Bookmark, BookmarkCheck, ExternalLink, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { api } from "../lib/api";
import { saveJob, STATUS_LABELS, unsaveJob } from "../lib/saved";
import { Job } from "../types/job";
import AiExplain from "./AiExplain";
import CompanyAvatar from "./CompanyAvatar";
import CoverLetter from "./CoverLetter";
import DeadlineBadge from "./DeadlineBadge";
import { formatSalary, ScoreBadge } from "./JobCard";
import JobImprove, { JobImprovement } from "./JobImprove";

type Requirements = {
  maxAge?: number;
  minAge?: number;
  ageReferenceDate?: string;
  minEducation?: string;
  subjects?: string[];
  minCgpa?: number;
  minExperienceYears?: number;
  maxExperienceYears?: number;
  freshersWelcome?: boolean;
};

type Detail = { job: Job; improvement: JobImprovement | null; requirements: Requirements; sources: FoundOn[] };
type FoundOn = { name: string; adapter: string; url: string; firstSeen: string; lastSeen: string | null; removed: boolean };

function requirementLines(r: Requirements): string[] {
  const lines: string[] = [];
  if (r.minAge !== undefined || r.maxAge !== undefined) {
    lines.push(
      `Age ${r.minAge !== undefined ? `${r.minAge}–${r.maxAge}` : `up to ${r.maxAge}`}${r.ageReferenceDate ? ` (as on ${r.ageReferenceDate})` : ""}`
    );
  }
  if (r.minEducation) lines.push(`${r.minEducation} degree${r.subjects?.length ? ` in ${r.subjects.join(" / ")}` : ""}`);
  if (r.minCgpa !== undefined) lines.push(`CGPA ${r.minCgpa.toFixed(2)} or more`);
  if (r.maxExperienceYears !== undefined) lines.push(`${r.minExperienceYears ?? 0}–${r.maxExperienceYears} years of experience`);
  else if (r.minExperienceYears) lines.push(`${r.minExperienceYears}+ years of experience`);
  if (r.freshersWelcome) lines.push("Fresh graduates may apply");
  return lines;
}

const sourceLabel = (s: FoundOn) => (s.adapter === "manual" ? "Link you added" : s.name);
const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const ELIGIBILITY = {
  pass: { label: "You're eligible", Icon: ShieldCheck, tone: "text-success" },
  fail: { label: "You're not eligible", Icon: ShieldAlert, tone: "text-destructive" },
  unknown: { label: "Check eligibility", Icon: ShieldQuestion, tone: "text-warning" },
};
const CHECK_ICON = { pass: "✓", fail: "✗", unknown: "?" };
const CHECK_TONE = { pass: "text-success", fail: "text-destructive", unknown: "text-warning" };

function Section({ title, children, className }: { title: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("card p-5", className)}>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// How the match score is worked out: each part, its own score and how much it counts
function ScoreBreakdown({ score, breakdown }: { score: number; breakdown: NonNullable<Job["match"]>["breakdown"] & object }) {
  const cut = breakdown.experienceFactor < 1 ? Math.round((1 - breakdown.experienceFactor) * 100) : 0;
  return (
    <div className="mt-4 border-t pt-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">How the {score}% match is worked out</p>
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr>
            <th>Part</th>
            <th>Its score</th>
            <th>Counts for</th>
          </tr>
        </thead>
        <tbody>
          {breakdown.parts.map((p) => (
            <tr key={p.label}>
              <td className="py-1 pr-2">{p.label}</td>
              <td className="py-1 pr-2 text-right font-medium tabular-nums">{p.score}%</td>
              <td className="py-1 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">counts {p.share}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">
        The match is the average of these, each counting for its share{cut ? `, then cut by ${cut}% because the job asks for more experience than your CV shows` : ""}.
      </p>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="card h-40 animate-pulse" />
      <div className="card h-64 animate-pulse" />
    </div>
  );
}

type Props = {
  id: string | number;
  // in the Jobs page's side pane: no "Back" link, and a link to the full page instead
  embedded?: boolean;
  // tells the list next to it that Save changed
  onSavedChange?: (jobId: number, status: Job["savedStatus"]) => void;
};

export default function JobDetailView({ id, embedded = false, onSavedChange }: Props) {
  // The answer belongs to one job id: while another job loads, the old one isn't shown as if it were it.
  const [loaded, setLoaded] = useState<{ id: string; data: Detail | null; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const key = String(id);

  useEffect(() => {
    let cancelled = false;
    api<Detail>(`/api/jobs/${encodeURIComponent(key)}`)
      .then((data) => !cancelled && setLoaded({ id: key, data, error: "" }))
      .catch((err: unknown) => !cancelled && setLoaded({ id: key, data: null, error: err instanceof Error ? err.message : "Could not load this job." }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = loaded?.id === key ? loaded : null;
  const data = current?.data ?? null;

  async function toggleSave() {
    if (!data) return;
    setBusy(true);
    setSaveError("");
    try {
      const nowSaved = data.job.savedStatus === null;
      if (nowSaved) await saveJob(data.job.id);
      else await unsaveJob(data.job.id);
      const status = nowSaved ? "saved" : null;
      setLoaded({ id: key, error: "", data: { ...data, job: { ...data.job, savedStatus: status } } });
      onSavedChange?.(data.job.id, status);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const back = embedded ? (
    <div className="flex items-center justify-between gap-2 border-b pb-3">
      <span className="text-xs font-medium text-muted-foreground">Summary</span>
      <Link href={`/jobs/${key}`} className="btn btn-secondary btn-sm">
        View full page <ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </div>
  ) : (
    <Link href="/" className="btn btn-ghost btn-sm -ml-3 text-muted-foreground">
      <ArrowLeft className="size-4" aria-hidden /> Back to jobs
    </Link>
  );

  if (current?.error) {
    return (
      <div className="space-y-4">
        {back}
        <p className="alert alert-error">{current.error}</p>
      </div>
    );
  }
  if (!data) return <DetailSkeleton />;

  const { job, improvement, requirements, sources } = data;
  const reqLines = requirementLines(requirements);
  const eligibility = job.match?.eligibility;
  const advanced = job.savedStatus && job.savedStatus !== "saved";
  const facts = [
    job.location,
    `${job.jobType} · ${job.category}`,
    job.field?.label,
    job.salaryMin !== null || job.salaryMax !== null || job.facts?.pay ? formatSalary(job) : null,
    job.facts?.experience ? `Experience: ${job.facts.experience}` : null,
  ].filter((f): f is string => Boolean(f));

  return (
    <div className="space-y-4">
      {back}

      {/* ----- header ----- */}
      <section className="space-y-4">
        <div className="flex items-start gap-4">
          <CompanyAvatar name={job.company} className="size-12 text-base" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-tight font-semibold tracking-tight">{job.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{job.company}</p>
          </div>
          <ScoreBadge job={job} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <span key={f} className="badge badge-gray font-normal">
              {f}
            </span>
          ))}
          <DeadlineBadge deadline={job.deadline} muted={Boolean(advanced)} />
          {job.isDemo ? <span className="badge badge-amber">Demo listing</span> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {job.applyUrl ? (
            <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              {job.applyUrl.startsWith("https://himalayas.app/") ? "View on Himalayas" : "Apply on the company site"}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
          {advanced ? (
            <Link href="/saved" className="btn btn-secondary">
              <BookmarkCheck className="size-4" aria-hidden /> {STATUS_LABELS[job.savedStatus!]}
            </Link>
          ) : (
            <button type="button" onClick={toggleSave} disabled={busy} aria-pressed={job.savedStatus === "saved"} className="btn btn-secondary">
              {job.savedStatus === "saved" ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
              {job.savedStatus === "saved" ? "Saved" : "Save"}
            </button>
          )}
        </div>
        {saveError ? <p className="alert alert-error">{saveError}</p> : null}
      </section>

      {/* ----- fit for you ----- */}
      {job.match ? (
        <div className={cn("grid gap-4", !embedded && "sm:grid-cols-2")}>
          <Section title="Why it fits you">
            <ul className="space-y-1.5 text-sm">
              {job.match.reasons.map((r) => (
                <li key={r.text} className="flex gap-2">
                  <span className={r.good ? "text-success" : "text-warning"} aria-hidden>
                    {r.good ? "✓" : "!"}
                  </span>
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
            {job.match.breakdown?.parts.length ? <ScoreBreakdown score={job.match.score} breakdown={job.match.breakdown} /> : null}
          </Section>

          {eligibility && eligibility.status !== "none" ? (
            <Section
              title={
                <span className={cn("flex items-center gap-2", ELIGIBILITY[eligibility.status].tone)}>
                  {(() => {
                    const { Icon } = ELIGIBILITY[eligibility.status];
                    return <Icon className="size-4" aria-hidden />;
                  })()}
                  {ELIGIBILITY[eligibility.status].label}
                </span>
              }
            >
              <ul className="space-y-1.5 text-sm">
                {eligibility.checks.map((c) => (
                  <li key={c.requirement} className="flex gap-2">
                    <span className={CHECK_TONE[c.status]} aria-hidden>
                      {CHECK_ICON[c.status]}
                    </span>
                    <span>
                      <span className="font-medium">{c.requirement}</span> — {c.reason}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="hint mt-3">Read automatically from the job text. Always confirm in the original post.</p>
            </Section>
          ) : (
            <Section title="Requirements">
              <p className="text-sm text-muted-foreground">
                {eligibility ? "No age, degree, CGPA or experience requirements found in the job text." : "Upload your CV to check eligibility."}
              </p>
            </Section>
          )}
        </div>
      ) : null}

      {embedded ? (
        <>
          {job.description ? (
            <Section title="About the job">
              <p className="line-clamp-6 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{job.description}</p>
            </Section>
          ) : null}
          <Link href={`/jobs/${job.id}`} className="btn btn-secondary w-full">
            Full text, skills to add, AI help and cover letter <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </>
      ) : (
        <FullDetails job={job} improvement={improvement} reqLines={reqLines} sources={sources} />
      )}
    </div>
  );
}

// The rest of the job's own page
function FullDetails({ job, improvement, reqLines, sources }: { job: Job; improvement: JobImprovement | null; reqLines: string[]; sources: FoundOn[] }) {
  return (
    <>
      {improvement ? <JobImprove improvement={improvement} /> : null}

      {/* ----- AI explanation (RAG) and cover letter ----- */}
      <AiExplain jobId={job.id} />
      <CoverLetter jobId={job.id} jobTitle={job.title} company={job.company} />

      {/* ----- requirements as read ----- */}
      {reqLines.length ? (
        <Section title="Requirements JobPulse found">
          <ul className="flex flex-wrap gap-1.5">
            {reqLines.map((line) => (
              <li key={line} className="badge badge-gray font-normal">
                {line}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* ----- full text ----- */}
      <Section title="About the job">
        {job.description ? (
          <div className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{job.description}</div>
        ) : (
          <p className="text-sm text-muted-foreground">No description saved. Open the original post for details.</p>
        )}
      </Section>

      {/* ----- where it was found ----- */}
      <Section title="Found on">
        {sources.length ? (
          <ul className="divide-y text-sm">
            {sources.map((s, i) => (
              // the same link can come from two sources (pasted + collected), so the key includes the position
              <li key={`${i}-${s.url}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span>
                  <span className="font-medium">{sourceLabel(s)}</span>
                  <span className="block text-xs text-muted-foreground">
                    first seen {formatDate(s.firstSeen)}
                    {s.removed ? " · no longer listed there" : ""}
                  </span>
                </span>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">
                  View <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{job.isDemo ? "Demo listing — not from a real site." : "No source recorded."}</p>
        )}
      </Section>
    </>
  );
}
