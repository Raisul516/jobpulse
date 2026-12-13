"use client";

// "Your career fields": what JobPulse found in your CV, and your own choice on top of it.
// Every click is saved at once. The first click turns the CV's suggestion into your own list.
import { FileText, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { FieldsResponse, getFields, saveFields } from "../lib/fields";

export default function CareerFields() {
  const [data, setData] = useState<FieldsResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getFields()
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load career fields."));
  }, []);

  async function save(fields: string[] | null) {
    setSaving(true);
    setError("");
    try {
      setData(await saveFields(fields));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  if (!data) {
    return (
      <section className="card p-5">
        <h2 className="font-semibold">Your career fields</h2>
        {error ? <p className="alert alert-error mt-2">{error}</p> : <p className="text-sm text-muted-foreground">Loading…</p>}
      </section>
    );
  }

  const followingCv = data.chosen === null;
  const toggle = (id: string) =>
    save(data.active.includes(id) ? data.active.filter((x) => x !== id) : [...data.active, id]);

  return (
    <section className="card space-y-3 p-5" aria-label="Your career fields">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Your career fields</h2>
        <span className={`badge ${followingCv ? "badge-blue" : "badge-purple"}`}>
          {saving ? <Loader2 size={12} className="animate-spin" aria-hidden /> : null}
          {followingCv ? "From your CV" : "Chosen by you"}
        </span>
      </div>

      <p className="text-sm text-muted-foreground">
        {data.active.length === 0
          ? followingCv
            ? "Confirm your CV and JobPulse works out your fields, or pick them here."
            : "None selected = jobs from any field count the same."
          : "Jobs in these fields get a higher match score. Other jobs stay visible, just lower. Click to add or remove."}
      </p>

      {data.detected.length ? (
        <ul className="space-y-1 text-sm">
          {data.detected.map((f) => (
            <li key={f.id} className="flex gap-2">
              <FileText size={15} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <strong>{f.label}</strong>{" "}
                <span className="text-muted-foreground">
                  because your CV has {f.evidence.slice(0, 5).join(", ")}
                  {f.evidence.length > 5 ? ` and ${f.evidence.length - 5} more` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {data.all.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={saving}
            aria-pressed={data.active.includes(f.id)}
            onClick={() => toggle(f.id)}
            className={`chip ${data.active.includes(f.id) ? "chip-active" : ""}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!followingCv ? (
        <button type="button" disabled={saving} onClick={() => save(null)} className="btn btn-secondary btn-sm">
          Use the fields from my CV
        </button>
      ) : null}
      {error ? <p className="alert alert-error">{error}</p> : null}
    </section>
  );
}
