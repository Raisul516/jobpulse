"use client";

// "Delete my account" on My profile: removes the account with its CV, preferences, saved jobs and devices.
// Asks for the password again. The admin account can't be deleted (it looks after the job sources).
import { Loader2, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { api, ApiError, UNAUTHORIZED_EVENT } from "../lib/api";
import { useCurrentUser } from "./AuthGate";

export default function DeleteAccount() {
  const { isAdmin, email } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (isAdmin) return null;

  async function remove(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/account", { method: "DELETE", body: { password } });
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT)); // back to the login page
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete the account.");
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-semibold">Delete my account</h2>
      <p className="text-sm text-muted-foreground">
        Deletes {email} with your CV, preferences, saved jobs and notification devices. This can&apos;t be undone.
      </p>
      {open ? (
        <form onSubmit={remove} className="flex flex-wrap items-end gap-3">
          <label className="block min-w-56 flex-1">
            <span className="label">Type your password to confirm</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="input"
            />
          </label>
          <button type="submit" disabled={busy} className="btn btn-danger">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            Delete for good
          </button>
          <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="btn btn-danger">
          <Trash2 className="size-4" aria-hidden />
          Delete my account
        </button>
      )}
      {error ? <p className="alert alert-error">{error}</p> : null}
    </section>
  );
}
