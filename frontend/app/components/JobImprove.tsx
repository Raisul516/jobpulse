// "How to raise this score": what one job's match score becomes with the skills (and experience) you're missing.
// Worked out by the backend with the same scoring as the match badge (backend/src/lib/skillSimulator.ts).
import { TrendingUp } from "lucide-react";
import Link from "next/link";

type Step = { score: number; isMatch: boolean };
export type JobImprovement = {
  threshold: number;
  now: Step;
  skills: string[]; // the job mentions these and they aren't on your CV
  oneSkill: Step | null; // with any one of them; null = no gain
  enough: number | null; // how many of them make it a match
  allSkills: Step | null;
  experience: (Step & { years: number }) | null;
  both: Step | null;
  blockedBy: { kind: "filters" | "experience" | "requirement" | "score"; text: string } | null;
};

const yearsText = (n: number) => `${n} more year${n === 1 ? "" : "s"} of experience`;

function Row({ label, step, now, threshold }: { label: string; step: Step; now: number; threshold: number }) {
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="flex shrink-0 items-center gap-2 tabular-nums">
          {step.score > now ? <span className="text-xs text-muted-foreground">+{step.score - now}</span> : null}
          <span className={`badge ${step.isMatch ? "badge-green" : "badge-gray"}`}>
            {step.score}%{step.isMatch ? " · match" : ""}
          </span>
        </span>
      </div>
      {/* the thin line marks your threshold */}
      <div className="relative h-2 rounded-full bg-muted" aria-hidden>
        <div className={`h-2 rounded-full ${step.isMatch ? "bg-success" : "bg-warning"}`} style={{ width: `${step.score}%` }} />
        <div className="absolute -top-0.5 h-3 w-0.5 bg-foreground" style={{ left: `${Math.min(threshold, 99.5)}%` }} />
      </div>
    </li>
  );
}

export default function JobImprove({ improvement: i }: { improvement: JobImprovement }) {
  const anyGain = i.allSkills || i.experience || i.both;
  if (!anyGain && !i.skills.length && i.now.isMatch) return null; // nothing to improve

  const row = { now: i.now.score, threshold: i.threshold };
  const several = i.skills.length > 1;
  return (
    <section className="card space-y-4 p-5">
      <div className="space-y-1">
        <h2 className="section-title flex items-center gap-2">
          <TrendingUp size={18} className="text-primary" aria-hidden />
          {anyGain || !i.skills.length ? "How to raise this score" : "Other skills this job asks for"}
        </h2>
        {i.enough ? (
          <p className="text-sm">
            <strong>
              {i.enough === 1
                ? several
                  ? "Any one of these skills"
                  : `${i.skills[0]} alone`
                : i.enough === i.skills.length
                  ? `These ${i.enough} skills together`
                  : `Any ${i.enough} of these skills`}
            </strong>{" "}
            would make this job a match.
          </p>
        ) : null}
      </div>

      {i.skills.length ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">The job mentions these, and they aren&apos;t on your CV:</p>
          <ul className="flex flex-wrap gap-2">
            {i.skills.map((s) => (
              <li key={s} className="badge badge-amber">
                {s}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {anyGain ? (
        <ul className="space-y-3">
          <Row label="Now" step={i.now} {...row} />
          {i.oneSkill && several ? <Row label="With any one of these skills" step={i.oneSkill} {...row} /> : null}
          {i.allSkills ? (
            <Row label={several ? `With all ${i.skills.length} skills` : `With ${i.skills[0]}`} step={i.allSkills} {...row} />
          ) : null}
          {i.experience ? <Row label={`With ${yearsText(i.experience.years)}`} step={i.experience} {...row} /> : null}
          {i.both && i.experience ? (
            <Row label={`With ${several ? "all the skills" : i.skills[0]} and ${yearsText(i.experience.years)}`} step={i.both} {...row} />
          ) : null}
        </ul>
      ) : null}

      {i.skills.length && !i.allSkills ? (
        <p className="text-sm text-muted-foreground">
          {i.experience
            ? "More skills alone won't change this score: experience is what cuts it."
            : "More skills won't change this score: you already have enough of the ones it counts."}{" "}
          The employer may still expect the skills above, so check which ones are a must.
        </p>
      ) : null}
      {!i.skills.length && !i.now.isMatch ? (
        <p className="text-sm text-muted-foreground">JobPulse found no missing skill here that would raise the score.</p>
      ) : null}
      {i.blockedBy ? (
        <p className="text-sm text-warning">
          {i.blockedBy.kind === "score"
            ? `Even then it stays below your ${i.threshold}% threshold: the rest of the score is how close the job is to your CV and your fields.`
            : `Still in the way: ${i.blockedBy.text}`}
        </p>
      ) : null}

      {i.skills.length ? (
        <p className="hint">
          Already have one of these? Add it on{" "}
          <Link href="/profile" className="link">
            My profile
          </Link>
          , but only if you can show it in an interview.
          {i.allSkills ? " The real score can differ by a few points, because your profile is then compared with the job again." : ""}
        </p>
      ) : null}
      {anyGain ? <p className="hint">The line on each bar is your {i.threshold}% threshold.</p> : null}
    </section>
  );
}
