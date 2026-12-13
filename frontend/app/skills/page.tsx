"use client";

// Skill gap: the backend takes the open jobs closest to your CV ("your target jobs"), counts the skills they ask for,
// and splits them into skills you have and skills you're missing. An LLM can turn the top gaps into a study plan.
import { ChartColumnIncreasing, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import SkillSimulator from "../components/SkillSimulator";
import { api, ApiError } from "../lib/api";

type SkillCount = { skill: string; jobs: number; percent: number; examples: { id: number; title: string; company: string }[] };
type SkillGap = {
  jobsAnalyzed: number;
  basedOnCv: boolean;
  mySkills: string[];
  gaps: SkillCount[];
  strengths: SkillCount[];
  softSkills: (SkillCount & { have: boolean })[];
};

const SHOW = 12;

function SkillRow({ item, have }: { item: SkillCount; have: boolean }) {
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{item.skill}</span>
        <span className="text-muted-foreground tabular-nums">
          {item.jobs} job{item.jobs === 1 ? "" : "s"} · {item.percent}%
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted" aria-hidden>
        <div
          className={`h-2 rounded-full ${have ? "bg-success" : "bg-warning"}`}
          style={{ width: `${Math.max(item.percent, 3)}%` }}
        />
      </div>
      <p className="truncate text-xs text-muted-foreground">
        e.g.{" "}
        {item.examples.map((job, i) => (
          <span key={job.id}>
            {i ? ", " : ""}
            <Link href={`/jobs/${job.id}`} className="hover:underline">
              {job.title}
            </Link>
          </span>
        ))}
      </p>
    </li>
  );
}

function SkillList({ title, items, have, empty }: { title: string; items: SkillCount[]; have: boolean; empty: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOW);
  return (
    <section className="card min-w-0 space-y-4 p-5">
      <h2 className="section-title">{title}</h2>
      {items.length ? (
        <ul className="space-y-4">
          {shown.map((item) => (
            <SkillRow key={item.skill} item={item} have={have} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
      {items.length > SHOW ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      ) : null}
    </section>
  );
}

export default function SkillsPage() {
  const [gap, setGap] = useState<SkillGap | null>(null);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<{ text: string; model: string } | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState("");

  useEffect(() => {
    api<SkillGap>("/api/skills/gap")
      .then(setGap)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the skill gap."));
  }, []);

  async function makePlan() {
    setPlanBusy(true);
    setPlanError("");
    try {
      setPlan(await api<{ text: string; model: string }>("/api/skills/plan", { method: "POST" }));
    } catch (err) {
      setPlanError(err instanceof ApiError ? err.message : "Could not make a plan.");
    } finally {
      setPlanBusy(false);
    }
  }

  return (
    <main className="page space-y-6">
      <div>
        <h1 className="page-title flex items-center gap-2">
          <ChartColumnIncreasing className="text-primary" aria-hidden />
          Skill gap
        </h1>
        <p className="page-sub">Which skills do the jobs that suit you ask for, and which are missing from your CV?</p>
      </div>

      {error ? <p className="alert alert-error">{error}</p> : null}
      {!gap && !error ? (
        <div className="card flex items-center gap-3 p-5 text-muted-foreground">
          <Loader2 className="animate-spin" aria-hidden /> Counting skills in your jobs…
        </div>
      ) : null}

      {gap ? (
        gap.jobsAnalyzed === 0 ? (
          <p className="card p-5 text-sm text-muted-foreground">
            No jobs have skill data yet. Skills are read from new jobs in the background when the AI service is running — check back
            in a few minutes.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Based on the {gap.jobsAnalyzed} open job{gap.jobsAnalyzed === 1 ? "" : "s"}{" "}
              {gap.basedOnCv ? "closest to your CV" : "in JobPulse"}.
              {gap.basedOnCv ? null : (
                <>
                  {" "}
                  <Link href="/profile" className="text-primary hover:underline">
                    Upload your CV
                  </Link>{" "}
                  to compare with jobs in your own field.
                </>
              )}
            </p>

            <SkillSimulator />

            <section className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="section-title flex items-center gap-2">
                  <Sparkles size={18} className="text-primary" aria-hidden />
                  What should I learn next?
                </h2>
                {!plan ? (
                  <button type="button" onClick={makePlan} disabled={planBusy || !gap.gaps.length} className="btn btn-secondary btn-sm">
                    {planBusy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
                    {planBusy ? "Planning…" : "Make a learning plan"}
                  </button>
                ) : null}
              </div>
              {plan ? (
                <>
                  <p className="whitespace-pre-line text-sm leading-relaxed">{plan.text}</p>
                  <p className="hint">Written by AI ({plan.model}) from the numbers below and your CV profile.</p>
                </>
              ) : !planError ? (
                <p className="text-sm text-muted-foreground">
                  {gap.gaps.length
                    ? `Your top missing skill is ${gap.gaps[0].skill} (asked in ${gap.gaps[0].percent}% of these jobs). Get a 4-week AI study plan for your biggest gaps.`
                    : "You already have every technical skill these jobs ask for."}
                </p>
              ) : null}
              {planError ? <p className="alert alert-error">{planError}</p> : null}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <SkillList title="Missing from your CV" items={gap.gaps} have={false} empty="No missing technical skills." />
              <SkillList
                title="You have these"
                items={gap.strengths}
                have
                empty={gap.mySkills.length ? "None of your CV skills appear in these jobs." : "Add skills on My profile to see your strengths."}
              />
            </div>

            {gap.softSkills.length ? (
              <section className="card space-y-3 p-5">
                <h2 className="section-title">Soft skills & languages</h2>
                <div className="flex flex-wrap gap-2">
                  {gap.softSkills.map((s) => (
                    <span key={s.skill} className={`badge ${s.have ? "badge-green" : "badge-gray"}`}>
                      {s.skill} · {s.percent}%{s.have ? " ✓" : ""}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}

            <p className="hint">
              Skills are matched from a fixed list, so a skill a job describes in other words may be missed. The percentages show how
              often each skill is asked, not how important it is.
            </p>
          </>
        )
      ) : null}
    </main>
  );
}
