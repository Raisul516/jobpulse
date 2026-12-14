"use client";

// Wraps the whole site. Until you're logged in it shows the login form, or "Create an account" (anyone can
// sign up; the very first account becomes the admin, who looks after the job sources).
// If the session runs out while you're using the site, the API answers 401 and this switches back to login.
// Once you're in, useCurrentUser() tells any page who you are.
import { Loader2, LockKeyhole } from "lucide-react";
import Image from "next/image";
import { createContext, FormEvent, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError, UNAUTHORIZED_EVENT } from "../lib/api";

export type CurrentUser = { id: number; email: string; name: string | null; isAdmin: boolean };
type Status = { setupRequired: boolean; user: CurrentUser | null };

const CurrentUserContext = createContext<CurrentUser | null>(null);

// Who is logged in. Only used inside the gate, where there is always someone.
export function useCurrentUser(): CurrentUser {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser outside AuthGate");
  return user;
}

const MIN_PASSWORD = 10;

type Mode = "setup" | "signup" | "login";

function AuthForm({ mode, onDone, onSwitch }: { mode: Mode; onDone: () => void; onSwitch?: () => void }) {
  const newAccount = mode !== "login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (newAccount && password !== repeat) {
      setError("The two passwords are different.");
      return;
    }
    setBusy(true);
    try {
      await api(newAccount ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        body: newAccount ? { email, password, name: name || undefined } : { email, password },
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Image src="/icon-192.png" alt="" width={48} height={48} className="rounded-xl" />
          <h1 className="text-xl font-bold">{newAccount ? "Create your JobPulse account" : "Log in to JobPulse"}</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "setup"
              ? "The first account. It also looks after the job sources for everyone."
              : newAccount
                ? "Free. Jobs matched to your CV, deadline reminders and an application tracker."
                : "Your personal job tracker."}
          </p>
        </div>

        {newAccount ? (
          <label className="block">
            <span className="label">Name (optional)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="input" />
          </label>
        ) : null}
        <label className="block">
          <span className="label">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="input" />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input
            type="password"
            required
            minLength={newAccount ? MIN_PASSWORD : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={newAccount ? "new-password" : "current-password"}
            aria-describedby={newAccount ? "password-hint" : undefined}
            className="input"
          />
        </label>
        {newAccount ? (
          <p id="password-hint" className="hint -mt-3">
            At least {MIN_PASSWORD} characters.
          </p>
        ) : null}
        {newAccount ? (
          <label className="block">
            <span className="label">Repeat password</span>
            <input
              type="password"
              required
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              autoComplete="new-password"
              className="input"
            />
          </label>
        ) : null}

        {error ? <p className="alert alert-error">{error}</p> : null}

        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <LockKeyhole size={16} aria-hidden />}
          {newAccount ? "Create account" : "Log in"}
        </button>

        {newAccount ? (
          <p className="text-xs text-muted-foreground">
            Your CV, preferences and saved jobs are kept with your account and only you can see them. They are used to
            match jobs to you, and parts of your CV are sent to Google Gemini only when you use the AI features. You
            can delete your account and all of it at any time on My profile.
          </p>
        ) : null}

        {onSwitch ? (
          <p className="text-center text-sm text-muted-foreground">
            {newAccount ? "Already have an account? " : "New to JobPulse? "}
            <button type="button" onClick={onSwitch} className="link">
              {newAccount ? "Log in" : "Create an account"}
            </button>
          </p>
        ) : null}
      </form>
    </main>
  );
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const [signingUp, setSigningUp] = useState(false);

  const check = useCallback(() => {
    api<Status>("/api/auth/status")
      .then((s) => {
        setStatus(s);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not reach the JobPulse server."));
  }, []);

  useEffect(() => {
    check();
    // a request somewhere on the page got "401 Please log in" -> ask again
    window.addEventListener(UNAUTHORIZED_EVENT, check);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, check);
  }, [check]);

  // The free server sleeps when nobody uses it: say why the first visit takes long
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);

  if (error && !status) {
    return (
      <main className="page-narrow">
        <div className="alert alert-error flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={check} className="btn btn-secondary btn-sm">
            Try again
          </button>
        </div>
      </main>
    );
  }
  if (!status) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-20 text-center text-muted-foreground">
        <Loader2 className="animate-spin" aria-label="Loading" />
        {slow ? <p className="text-sm">Waking up the server. This can take about a minute.</p> : null}
      </main>
    );
  }
  if (status.setupRequired) return <AuthForm mode="setup" onDone={check} />;
  if (!status.user) {
    return signingUp ? (
      <AuthForm key="signup" mode="signup" onDone={check} onSwitch={() => setSigningUp(false)} />
    ) : (
      <AuthForm key="login" mode="login" onDone={check} onSwitch={() => setSigningUp(true)} />
    );
  }
  return <CurrentUserContext.Provider value={status.user}>{children}</CurrentUserContext.Provider>;
}
