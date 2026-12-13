// One job as a compact row: company initials, title, the facts that are known, the match score and Save.
// Rows sit in a bordered list (see JOB_LIST below). With onSelect, a click opens the job in the side pane
// (Jobs page on a computer); otherwise the title links to the job's own page.
import { Bookmark, BookmarkCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { STATUS_LABELS } from "../lib/saved";
import { Job } from "../types/job";
import CompanyAvatar from "./CompanyAvatar";
import { daysLeft } from "./DeadlineBadge";

// The list around the rows
export const JOB_LIST = "card divide-y overflow-hidden";

type JobCardProps = {
  job: Job;
  // Called when the user clicks Save / Saved. Leave out to hide the button.
  onToggleSave?: (job: Job) => void;
  busy?: boolean;
  selected?: boolean;
  onSelect?: (job: Job) => void;
};

// Taka salary first; otherwise pay in another currency (remote jobs), as the job states it
function formatSalary({ salaryMin: min, salaryMax: max, facts }: Pick<Job, "salaryMin" | "salaryMax" | "facts">): string {
  if (min === null && max === null) return facts?.pay ?? "Not stated";
  if (min !== null && max !== null && min !== max) {
    return `${min.toLocaleString()} – ${max.toLocaleString()} BDT`;
  }
  return `${(max ?? min)!.toLocaleString()} BDT`;
}

// Only what is known: no "Not stated" noise in the list.
export function JobFacts({ job }: { job: Job }) {
  const pay = job.salaryMin !== null || job.salaryMax !== null || job.facts?.pay ? formatSalary(job) : null;
  const days = job.deadline ? daysLeft(job.deadline) : null;
  const applied = job.savedStatus && job.savedStatus !== "saved";
  const facts: { text: string; tone?: string }[] = [];
  if (days !== null && days >= 0 && days <= 7 && !applied)
    facts.push({ text: days === 0 ? "Last day today" : `Closes in ${days} day${days === 1 ? "" : "s"}`, tone: "badge-amber" });
  if (pay) facts.push({ text: pay, tone: "text-foreground" });
  if (job.facts?.experience) facts.push({ text: job.facts.experience === "Freshers welcome" ? "Freshers welcome" : `${job.facts.experience} exp.` });
  if (job.isDemo) facts.push({ text: "Demo listing", tone: "badge-amber" });
  if (!facts.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {facts.map((f) => (
        <span key={f.text} className={cn("badge badge-gray font-normal", f.tone)}>
          {f.text}
        </span>
      ))}
    </div>
  );
}

// "87% match": green when it counts as a match for you
export function ScoreBadge({ job }: { job: Job }) {
  if (!job.match) return null;
  const { score, isMatch } = job.match;
  return (
    <span className={cn("badge border", isMatch ? "badge-green border-transparent" : "bg-transparent text-muted-foreground")} title={job.match.reasons.map((r) => r.text).join("\n")}>
      {score}% match
    </span>
  );
}

function SaveButton({ job, onToggleSave, busy }: Required<Pick<JobCardProps, "job" | "onToggleSave">> & { busy?: boolean }) {
  // Already past "saved" (applied, interview...): don't let one click throw that away — link to the tracker instead.
  if (job.savedStatus && job.savedStatus !== "saved") {
    return (
      <Link href="/saved" className="badge badge-blue" onClick={(e) => e.stopPropagation()}>
        {STATUS_LABELS[job.savedStatus]}
      </Link>
    );
  }
  const saved = job.savedStatus === "saved";
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleSave(job);
      }}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${job.title} from saved` : `Save ${job.title}`}
      title={saved ? "Saved" : "Save"}
      className="btn btn-ghost size-8 p-0 text-muted-foreground"
    >
      {saved ? <BookmarkCheck className="size-4 text-foreground" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
    </button>
  );
}

export default function JobCard({ job, onToggleSave, busy, selected, onSelect }: JobCardProps) {
  const meta = [job.company, job.location, job.jobType].filter(Boolean).join(" · ");
  return (
    <article
      onClick={onSelect ? () => onSelect(job) : undefined}
      className={cn(
        "relative flex gap-3 px-4 py-3.5 transition-colors",
        onSelect && "cursor-pointer hover:bg-muted/50",
        selected && "lg:bg-muted/70 lg:before:absolute lg:before:inset-y-0 lg:before:left-0 lg:before:w-0.5 lg:before:bg-primary"
      )}
    >
      <CompanyAvatar name={job.company} />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm leading-snug font-medium">
          {/* On phones (and without a side pane) the title opens the job's page */}
          <Link
            href={`/jobs/${job.id}`}
            onClick={(e) => {
              if (onSelect && window.matchMedia("(min-width: 1024px)").matches) e.preventDefault();
            }}
            className="hover:underline underline-offset-4"
          >
            {job.title}
          </Link>
        </h2>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">{meta}</p>
        <JobFacts job={job} />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <ScoreBadge job={job} />
        {onToggleSave ? <SaveButton job={job} onToggleSave={onToggleSave} busy={busy} /> : null}
      </div>
    </article>
  );
}

export { formatSalary };
