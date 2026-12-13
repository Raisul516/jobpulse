"use client";

// Applications: every job you saved, as a board with one column per status (Saved → Applied → Interview → Offer).
// Move a card with its status menu. On phones the columns scroll sideways.
import { BookmarkPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { daysLeft } from "../components/DeadlineBadge";
import { api } from "../lib/api";
import { APPLICATION_STATUSES, ApplicationStatus, SavedJob } from "../lib/saved";
import SavedJobRow from "./SavedJobRow";

const COLUMN_TITLES: Record<ApplicationStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

export default function SavedPage() {
  const [items, setItems] = useState<SavedJob[] | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api<{ saved: SavedJob[] }>("/api/saved")
      .then((body) => {
        setItems(body.saved);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load saved jobs."));
  }, [reloadKey]);

  function replaceItem(updated: SavedJob) {
    setItems((old) => old?.map((item) => (item.job.id === updated.job.id ? updated : item)) ?? null);
  }

  function removeItem(jobId: number) {
    setItems((old) => old?.filter((item) => item.job.id !== jobId) ?? null);
  }

  if (error) {
    return (
      <main className="page-narrow">
        <div className="alert alert-error flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="btn btn-secondary btn-sm">
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (!items) {
    return (
      <main className="page space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="card h-40 animate-pulse" />
      </main>
    );
  }

  // Saved but not applied, and the deadline is within 3 days: the ones to act on today.
  const dueSoon = items.filter((i) => i.status === "saved" && i.job.deadline && daysLeft(i.job.deadline) >= 0 && daysLeft(i.job.deadline) <= 3).length;

  return (
    <main className="mx-auto flex w-full max-w-[90rem] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
      <div>
        <h1 className="page-title">Applications</h1>
        <p className="page-sub">Jobs you saved, nearest deadline first. Move a card when its status changes.</p>
      </div>

      {items.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <BookmarkPlus className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">Nothing saved yet</p>
          <p className="text-sm text-muted-foreground">Press Save on a job you like and track it here until you get the offer.</p>
          <Link href="/" className="btn btn-primary btn-sm">
            Browse jobs
          </Link>
        </div>
      ) : (
        <>
          {dueSoon > 0 ? (
            <p className="alert alert-warn">
              {dueSoon} saved job{dueSoon === 1 ? " closes" : "s close"} in 3 days or less. Apply soon.
            </p>
          ) : null}

          <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 xl:grid xl:grid-cols-5 xl:overflow-visible">
            {APPLICATION_STATUSES.map((status) => {
              const column = items.filter((i) => i.status === status);
              return (
                <section key={status} className="w-72 shrink-0 snap-start rounded-xl border bg-muted/40 p-3 xl:w-auto" aria-label={COLUMN_TITLES[status]}>
                  <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-medium">
                    {COLUMN_TITLES[status]}
                    <span className="badge badge-gray">{column.length}</span>
                  </h2>
                  {column.length ? (
                    <ul className="space-y-2">
                      {column.map((item) => (
                        <SavedJobRow key={item.job.id} item={item} onChange={replaceItem} onRemove={removeItem} />
                      ))}
                    </ul>
                  ) : (
                    <p className="px-1 pb-1 text-xs text-muted-foreground">No jobs here.</p>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
