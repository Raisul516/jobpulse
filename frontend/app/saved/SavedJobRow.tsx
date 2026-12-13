"use client";

// One saved job as a card on the Applications board: move it to another column, keep notes, or remove it.
import { ExternalLink, StickyNote, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { daysLeft } from "../components/DeadlineBadge";
import { APPLICATION_STATUSES, ApplicationStatus, saveJob, SavedJob, STATUS_LABELS, unsaveJob } from "../lib/saved";

type Props = {
  item: SavedJob;
  onChange: (updated: SavedJob) => void;
  onRemove: (jobId: number) => void;
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// The one date that matters for this card: the deadline while you haven't applied, then when you applied.
function When({ item }: { item: SavedJob }) {
  const { job } = item;
  if (item.status === "saved") {
    if (!job.deadline) return null;
    const days = daysLeft(job.deadline);
    const text = days < 0 ? "Deadline passed" : days === 0 ? "Last day today" : `Closes in ${days} day${days === 1 ? "" : "s"}`;
    return <span className={cn("badge font-normal", days >= 0 && days <= 3 ? "badge-amber" : "badge-gray")}>{text}</span>;
  }
  return item.appliedAt ? <span className="text-xs text-muted-foreground">Applied {formatDate(item.appliedAt)}</span> : null;
}

export default function SavedJobRow({ item, onChange, onRemove }: Props) {
  const { job } = item;
  const [notes, setNotes] = useState(item.notes ?? "");
  const [notesOpen, setNotesOpen] = useState(Boolean(item.notes));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function update(changes: { status?: ApplicationStatus; notes?: string | null }, doneMessage: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body = await saveJob(job.id, changes);
      const saved = body.saved as { status: ApplicationStatus; notes: string | null; appliedAt: string | null; updatedAt: string };
      onChange({ ...item, status: saved.status, notes: saved.notes, appliedAt: saved.appliedAt, updatedAt: saved.updatedAt });
      setMessage(doneMessage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove "${job.title}" from your saved jobs? Your notes for it will be deleted.`)) return;
    setBusy(true);
    try {
      await unsaveJob(job.id);
      onRemove(job.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove.");
      setBusy(false);
    }
  }

  const notesChanged = notes.trim() !== (item.notes ?? "");

  return (
    <li className="space-y-2.5 rounded-lg border bg-background p-3 shadow-xs">
      <div>
        <Link href={`/jobs/${job.id}`} className="text-sm leading-snug font-medium hover:underline underline-offset-4">
          {job.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {job.company} · {job.location}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <When item={item} />
        {job.status !== "open" ? <span className="badge badge-gray font-normal">Listing {job.status}</span> : null}
      </div>

      {notesOpen ? (
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          // save when you click away from the box, only if something changed
          onBlur={() => notesChanged && update({ notes }, "Notes saved")}
          rows={2}
          maxLength={2000}
          aria-label={`Notes for ${job.title}`}
          placeholder="Sent CV on 20 Nov, contact: HR team…"
          className="input text-xs"
        />
      ) : null}

      <div className="flex items-center gap-1">
        <select
          value={item.status}
          disabled={busy}
          onChange={(e) => update({ status: e.target.value as ApplicationStatus }, "Moved")}
          aria-label={`Status of ${job.title}`}
          className="input h-7 w-auto flex-1 px-2 text-xs"
        >
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        {!notesOpen ? (
          <button type="button" onClick={() => setNotesOpen(true)} className="btn btn-ghost size-7 p-0 text-muted-foreground" title="Add notes" aria-label={`Add notes for ${job.title}`}>
            <StickyNote className="size-3.5" aria-hidden />
          </button>
        ) : null}
        {job.applyUrl ? (
          <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost size-7 p-0 text-muted-foreground" title="Open the original post" aria-label={`Open the original post for ${job.title}`}>
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : null}
        <button type="button" onClick={remove} disabled={busy} className="btn btn-ghost size-7 p-0 text-muted-foreground hover:text-destructive" title="Remove" aria-label={`Remove ${job.title}`}>
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>

      {busy ? <p className="hint">Saving…</p> : null}
      {message && !busy ? <p className="text-xs text-success">{message} ✓</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </li>
  );
}
