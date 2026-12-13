"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Screening } from "../../lib/screening";
import { Field, inputClass } from "./application-form";

export default function ScreeningForm({ screening, moving, busy, onSave, onCancel }: {
  screening: Screening | null | undefined;
  moving: boolean;
  busy: boolean;
  onSave: (screening: Screening) => void;
  onCancel: () => void;
}) {
  const [timing, setTiming] = useState<Screening["timing"]>(screening?.timing ?? "deadline");

  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    formRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView({ block: "nearest" });
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    const urlField = event.currentTarget.elements.namedItem("screeningUrl") as HTMLInputElement;
    const url = read("screeningUrl");
    if (url && !/^https?:\/\//i.test(url)) {
      urlField.setCustomValidity("Enter a link starting with https:// or http://.");
      urlField.reportValidity();
      return;
    }

    onSave({
      kind: read("kind") as Screening["kind"],
      timing,
      date: read("date"),
      time: read("time") || null,
      url: url || null,
      notes: read("notes") || null,
      completedAt: screening?.completedAt ?? null,
      ...(screening?.previous ? { previous: screening.previous } : {}),
    });
  }

  return (
    <form ref={formRef} tabIndex={-1} onSubmit={submit} className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{moving ? "Move to Screening" : "Screening details"}</h2>
      <p className="mt-1 text-sm text-slate-600">Add the scheduled session or the deadline for this screening.</p>
      <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
        <Field label="Screening type">
          <select name="kind" defaultValue={screening?.kind ?? "AI screening"} className={inputClass}>
            <option>AI screening</option>
            <option>Screening call</option>
            <option>Other screening</option>
          </select>
        </Field>
        <Field label="Timing">
          <select value={timing} onChange={(event) => setTiming(event.target.value === "slot" ? "slot" : "deadline")} className={inputClass}>
            <option value="deadline">Deadline</option>
            <option value="slot">Scheduled session</option>
          </select>
        </Field>
        <Field label={timing === "deadline" ? "Deadline date" : "Session date"}>
          <input name="date" type="date" required defaultValue={screening?.date} className={inputClass} />
        </Field>
        <Field label={timing === "deadline" ? "Deadline time (optional)" : "Session time"}>
          <input name="time" type="time" required={timing === "slot"} defaultValue={screening?.time ?? ""} className={inputClass} />
        </Field>
        <Field label="Link (optional)" wide>
          <input name="screeningUrl" type="url" placeholder="https://" defaultValue={screening?.url ?? ""} onChange={(event) => event.target.setCustomValidity("")} className={inputClass} />
        </Field>
        <Field label="Notes (optional)" wide>
          <textarea name="notes" rows={3} defaultValue={screening?.notes ?? ""} className={inputClass} />
        </Field>
        <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-medium">Cancel</button>
          <button type="submit" className="min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white">
            {busy ? "Saving…" : moving ? "Save and move to Screening" : "Save screening"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
