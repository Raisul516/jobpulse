"use client";

// "What if I learned this?": pick missing skills (and extra experience) and see which jobs' match scores change.
// The backend does the maths (backend/src/lib/skillSimulator.ts); nothing here is saved.
import { ArrowRight, FlaskConical, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";

type Blocker = "filters" | "experience" | "requirement" | "score";
type Options =
  | { ready: false }
  | {
      ready: true;
      fields: string[];
      jobs: number;
      matchesNow: number;
      heldBack: Record<Blocker, number>;
      experienceYears: number | null;
      maxSkills: number;
      maxYears: number;
      options: { skill: string; jobs: number; newMatches: number; raised: number }[];
      notScored: string[];
    };
type Change = {
  id: number;
  title: string;
  company: string;
  before: number;
  after: number;
  adds: string[];
  blockedBy: { kind: Blocker; text: string } | null;
};
type Simulation = { newMatches: Change[]; stronger: Change[]; stillNot: Change[]; unchanged: number };

const SHOW_SKILLS = 12;
const SHOW_JOBS = 5;
const HELD_BACK: [Blocker, string][] = [
  ["experience", "not enough experience"],
  ["requirement", "a degree, age or other requirement"],
  ["score", "score below your threshold"],
  ["filters", "outside your filters"],
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

function ChangeList({ title, items, good }: { title: string; items: Change[]; good: boolean }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {(all ? items : items.slice(0, SHOW_JOBS)).map((c) => (
          <li key={c.id} className="flex items-start justify-between gap-3 p-3 text-sm">
            <div className="min-w-0">
              <Link href={`/jobs/${c.id}`} className="font-medium hover:underline">
                {c.title}
              </Link>
              <p className="text-xs text-muted-foreground">
                {c.company}
                {c.adds.length ? ` · asks for ${c.adds.join(", ")}` : ""}
              </p>
              {c.blockedBy ? <p className="mt-1 text-xs text-warning">Still blocked: {c.blockedBy.text}</p> : null}
            </div>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
              <span className="text-muted-foreground">{c.before}%</span>
              <ArrowRight size={14} className="text-muted-foreground" aria-label="becomes" />
              <span className={`badge ${good ? "badge-green" : "badge-gray"}`}>{c.after}%</span>
            </span>
          </li>
        ))}
      </ul>
      {items.length > SHOW_JOBS ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      ) : null}
    </div>
  );
}

export default function SkillSimulator() {
  const [options, setOptions] = useState<Options | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [years, setYears] = useState(0);
  // The result remembers which choice it belongs to, so an old answer is never shown for a new choice
  const [result, setResult] = useState<{ key: string; data?: Simulation; error?: string } | null>(null);
  const [error, setError] = useState("");
  const [allSkills, setAllSkills] = useState(false);

  useEffect(() => {
    let current = true;
    api<Options>(`/api/skills/simulate/options?years=${years}`)
      .then((data) => current && setOptions(data))
      .catch((err) => current && setError(errorText(err, "Could not load the simulator.")));
    return () => {
      current = false;
    };
  }, [years]);

  const chosen = skills.length > 0 || years > 0;
  const key = new URLSearchParams([...skills.map((s) => ["skills", s]), ["years", String(years)]]).toString();

  useEffect(() => {
    if (!chosen) return;
    let current = true;
    api<Simulation>(`/api/skills/simulate?${key}`)
      .then((data) => current && setResult({ key, data }))
      .catch((err) => current && setResult({ key, error: errorText(err, "Could not work out the result.") }));
    return () => {
      current = false;
    };
  }, [chosen, key]);

  if (error) return <p className="alert alert-error">{error}</p>;
  if (!options) return null;

  const heading = (
    <h2 className="section-title flex items-center gap-2">
      <FlaskConical size={18} className="text-primary" aria-hidden />
      What if I learned this?
    </h2>
  );
  if (!options.ready) {
    return (
      <section className="card space-y-2 p-5">
        {heading}
        <p className="text-sm text-muted-foreground">
          <Link href="/profile" className="text-primary hover:underline">
            Confirm the skills on your CV
          </Link>{" "}
          to see which new skills would raise your match scores.
        </p>
      </section>
    );
  }

  const full = skills.length >= options.maxSkills;
  // chosen skills stay visible even when the list is folded or its order changes
  const listed = options.options.filter((o, i) => allSkills || i < SHOW_SKILLS || skills.includes(o.skill));
  const sim = chosen && result?.key === key ? result : null;
  const heldBack = HELD_BACK.filter(([kind]) => options.heldBack[kind] > 0);
  const toggle = (skill: string) =>
    setSkills((now) => (now.includes(skill) ? now.filter((s) => s !== skill) : [...now, skill].slice(0, options.maxSkills)));

  return (
    <section className="card space-y-5 p-5">
      <div className="space-y-1">
        {heading}
        <p className="text-sm text-muted-foreground">
          {plural(options.jobs, "open job")} {options.fields.length ? `in your fields (${options.fields.join(", ")})` : "in JobPulse"}:{" "}
          <strong className="text-foreground">{options.matchesNow} match you now</strong>.
        </p>
        {heldBack.length ? (
          <p className="text-sm text-muted-foreground">
            What holds the others back: {heldBack.map(([kind, label]) => `${label} (${options.heldBack[kind]})`).join(", ")}.
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium" id="sim-skills">
          Skills to try <span className="font-normal text-muted-foreground">(up to {options.maxSkills}, most useful first)</span>
        </p>
        {options.options.length ? (
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="sim-skills">
            {listed.map((o) => {
              const on = skills.includes(o.skill);
              return (
                <button
                  key={o.skill}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => toggle(o.skill)}
                  className={`chip disabled:cursor-not-allowed disabled:opacity-50 ${on ? "chip-active" : ""}`}
                >
                  {o.skill}{" "}
                  <span className={on ? "opacity-80" : "text-muted-foreground"}>
                    · {o.newMatches ? `+${o.newMatches} ${o.newMatches === 1 ? "match" : "matches"}` : plural(o.jobs, "job")}
                  </span>
                </button>
              );
            })}
            {options.options.length > SHOW_SKILLS ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAllSkills(!allSkills)}>
                {allSkills ? "Show fewer" : `Show all ${options.options.length}`}
              </button>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">These jobs don&apos;t ask for a technical skill you&apos;re missing.</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium" id="sim-years">
          Experience
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="sim-years">
          {Array.from({ length: options.maxYears + 1 }, (_, n) => (
            <button
              key={n}
              type="button"
              aria-pressed={years === n}
              onClick={() => setYears(n)}
              className={`chip ${years === n ? "chip-active" : ""}`}
            >
              {n === 0 ? `As now (${plural(options.experienceYears ?? 0, "year")})` : `+${plural(n, "year")}`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 border-t border-border pt-4" aria-live="polite">
        {!chosen ? (
          <p className="text-sm text-muted-foreground">Choose a skill or more experience to see what changes.</p>
        ) : !sim ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Scoring your jobs again…
          </p>
        ) : sim.error ? (
          <p className="alert alert-error">{sim.error}</p>
        ) : sim.data ? (
          <>
            <p className="font-medium">
              {sim.data.newMatches.length
                ? `${sim.data.newMatches.length} more ${sim.data.newMatches.length === 1 ? "job" : "jobs"} would match you (${options.matchesNow} → ${options.matchesNow + sim.data.newMatches.length}).`
                : "No new matches from this choice."}
            </p>
            {!sim.data.newMatches.length && !years && options.heldBack.experience > options.heldBack.score ? (
              <p className="text-sm text-muted-foreground">
                Most of these jobs are held back by experience, not skills. Try &quot;+1 year&quot; together with your skills.
              </p>
            ) : null}
            <ChangeList key={`new-${key}`} title="New matches" items={sim.data.newMatches} good />
            <ChangeList key={`stronger-${key}`} title="Already a match, now stronger" items={sim.data.stronger} good />
            <ChangeList key={`not-${key}`} title="Higher score, but still not a match" items={sim.data.stillNot} good={false} />
            {sim.data.unchanged ? (
              <p className="text-sm text-muted-foreground">
                {plural(sim.data.unchanged, "other job")} {sim.data.unchanged === 1 ? "mentions" : "mention"} these skills, but the score stays
                the same: you already have enough of the skills {sim.data.unchanged === 1 ? "it asks" : "they ask"} for, or something else
                cuts the score.
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <p className="hint">
        Same scoring as your job list; nothing is saved to your profile. It shows your JobPulse match score, not your chance of getting
        the job. {options.notScored.length ? `Not included: ${options.notScored.join(", ")} (too easily confused with ordinary words).` : ""}
      </p>
    </section>
  );
}
