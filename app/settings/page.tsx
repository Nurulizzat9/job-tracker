"use client";

import Link from "next/link";
import { readApplicationSources, sourceCountLimit, sourceNameLimit, useApplicationSources } from "../components/application-sources";
import { PencilIcon, TrashIcon } from "../components/icons";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { readPipelineStages, stageBadges, usePipelineStages, type PipelineStage } from "../components/pipeline-stages";
import { createClient } from "../../lib/supabase/client";

const field = "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-normal";
const primary = "rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50";
const secondary = "shrink-0 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-50";

const profileFields = [
  ["fullName", "Full name", "Your name"],
  ["email", "Email", "you@example.com"],
  ["role", "Target role", "e.g. Data Analyst"],
  ["location", "Preferred location", "e.g. Kuala Lumpur or remote"],
] as const;
const reminderFields = [
  ["interview", "Interview reminders", "Before scheduled interviews"],
  ["followUp", "Follow-up reminders", "For applications that need a follow-up"],
  ["weekly", "Weekly summary email", "A Sunday recap of your pipeline"],
] as const;
const csvColumns = [
  "title", "company", "location", "work_type", "job_url", "employment_type", "experience_level",
  "salary_from", "salary_to", "requirements", "description", "status", "is_closed", "source",
  "applied_date", "next_step", "follow_up_date", "notes", "created_at",
] as const;

type Profile = Record<(typeof profileFields)[number][0], string>;
type Reminders = Record<(typeof reminderFields)[number][0], boolean> & { lead: string };
const emptyProfile: Profile = { fullName: "", email: "", role: "", location: "" };
const defaultReminders: Reminders = { interview: true, followUp: true, weekly: false, lead: "1440" };

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] lg:gap-8">
      <header>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export default function SettingsPage() {
  const stages = usePipelineStages();
  const sources = useApplicationSources();
  const [sourceDraft, setSourceDraft] = useState<string[] | null>(null);
  const [editingSource, setEditingSource] = useState<number | null>(null);
  const editableSources = sourceDraft ?? sources ?? [];

  const [stageDraft, setStageDraft] = useState<PipelineStage[] | null>(null);
  const [renaming, setRenaming] = useState("");
  const [draggingStage, setDraggingStage] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const editableStages = stageDraft ?? stages;
  const [profile, setProfile] = useState(emptyProfile);
  const [reminders, setReminders] = useState(defaultReminders);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState<{ section: string; text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!user || error) throw new Error("Log in to manage your settings.");
        if (!active) return;
        const stored = user.user_metadata.job_tracker_settings;
        setProfile({
          ...emptyProfile,
          fullName: typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : "",
          email: user.email ?? "",
          ...stored?.profile,
        });
        setReminders({ ...defaultReminders, ...stored?.reminders });
        setReady(true);

        const stages = await Promise.all(readPipelineStages(user.user_metadata.pipeline_stages, user.user_metadata.hidden_pipeline_stages).map(async ({ value: status }) => {
          const result = await supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", status);
          if (result.error) throw new Error(result.error.message);
          return [status, result.count ?? 0] as const;
        }));
        if (active) setCounts(Object.fromEntries(stages));
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load settings.");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>, section: "profile" | "reminders") {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(section);
    setFeedback(null);
    try {
      const supabase = createClient();
      const { data: { user }, error: readError } = await supabase.auth.getUser();
      if (!user || readError) throw new Error("Log in again to save your settings.");
      const stored = user.user_metadata.job_tracker_settings;
      const value = section === "profile"
        ? Object.fromEntries(Object.entries(profile).map(([name, text]) => [name, text.trim()]))
        : reminders;
      const { error } = await supabase.auth.updateUser({ data: {
        job_tracker_settings: { ...stored, [section]: value },
      } });
      if (error) throw new Error(error.message);
      setFeedback({ section, text: "Changes saved." });
    } catch (error) {
      setFeedback({ section, text: error instanceof Error ? error.message : "Could not save settings.", error: true });
    } finally {
      setBusy("");
    }
  }

  async function saveSources(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy || !sources || !sourceDraft) return;

    const names = sourceDraft.map((name) => name.trim());
    if (names.some((name) => !name || name.length > sourceNameLimit)) {
      setFeedback({ section: "sources", text: "Enter a name for each source.", error: true });
      return;
    }

    if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
      setFeedback({ section: "sources", text: "Use a different name for each source.", error: true });
      return;
    }

    setBusy("sources");
    setFeedback(null);
    try {
      const supabase = createClient();
      const { data: { user }, error: readError } = await supabase.auth.getUser();
      if (readError || !user) throw new Error("Log in again to save your sources.");
      const stored = readApplicationSources(user.user_metadata.application_sources);
      if (JSON.stringify(stored) !== JSON.stringify(sources)) {
        throw new Error("Your sources changed in another session. Reload Settings and try again.");
      }

      const { error } = await supabase.auth.updateUser({ data: { application_sources: names } });
      if (error) throw new Error(error.message);
      setSourceDraft(null);
      setEditingSource(null);
      setFeedback({ section: "sources", text: "Sources saved." });
    } catch (error) {
      setFeedback({ section: "sources", text: error instanceof Error ? error.message : "Could not save sources.", error: true });
    } finally {
      setBusy("");
    }
  }

  function moveStage(from: number, to: number) {
    if (from < 0 || from === to || to < 0 || to >= editableStages.length) return;
    const reordered = [...editableStages];
    const [stage] = reordered.splice(from, 1);
    reordered.splice(to, 0, stage);
    setStageDraft(reordered);
  }

  function finishDrag() {
    setDraggingStage(null);
    setDropTarget(null);
  }

  async function saveStages(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stageDraft || !ready || busy) return;
    const clean = stageDraft.map((stage) => ({ ...stage, label: stage.label.trim() }));
    if (!clean.some((stage) => stage.value !== "Ditolak")) {
      setFeedback({ section: "stages", text: "Keep at least one stage available for open applications.", error: true });
      return;
    }
    if (clean.some((stage) => !stage.label) || new Set(clean.map((stage) => stage.label.toLowerCase())).size !== clean.length) {
      setFeedback({ section: "stages", text: "Give each stage a unique name.", error: true });
      return;
    }

    setBusy("stages");
    try {
      const supabase = createClient();
      const removed = stages.filter((stage) => !clean.some((item) => item.value === stage.value));

      for (const stage of removed) {
        const history = [
          `status.eq.${stage.value}`,
          `stage_reached_at->${stage.value}.not.is.null`,
        ];
        if (stage.value === "Dipohon") history.push("applied_date.not.is.null");
        if (stage.value === "Ditolak") history.push("rejected_at.not.is.null");
        const query = supabase.from("applications").select("id", { count: "exact", head: true });
        // Every application has a Saved milestone based on its creation date.
        const { count, error } = await (stage.value === "Disimpan" ? query : query.or(history.join(",")));
        if (error) throw new Error(error.message);
        if (count) throw new Error(`"${stage.label}" is used by an application and cannot be deleted.`);
      }

      const hiddenStages = Object.keys(stageBadges).filter((value) => !clean.some((stage) => stage.value === value));
      const { error } = await supabase.auth.updateUser({
        data: { pipeline_stages: clean, hidden_pipeline_stages: hiddenStages },
      });
      if (error) throw new Error(error.message);
      setStageDraft(null);
      setRenaming("");
      setFeedback({ section: "stages", text: "Pipeline stages saved." });
    } catch (error) {
      setFeedback({ section: "stages", text: error instanceof Error ? error.message : "Could not save stages.", error: true });
    } finally {
      setBusy("");
    }
  }

  async function exportApplications() {
    if (!ready || busy) return;
    setBusy("export");
    setFeedback(null);
    try {
      const supabase = createClient();
      const rows = [csvColumns.join(",")];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from("applications").select(csvColumns.join(","))
          .order("id").range(offset, offset + pageSize - 1);
        if (error) throw new Error(error.message);
        const page = (data ?? []) as unknown as Record<(typeof csvColumns)[number], unknown>[];
        for (const item of page) rows.push(csvColumns.map((key) =>
          csvCell(key === "status" ? stages.find((stage) => stage.value === item.status)?.label ?? item.status : item[key]),
        ).join(","));
        if (page.length < pageSize) break;
      }
      const url = URL.createObjectURL(new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "jobtracker-applications.csv";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback({ section: "export", text: "CSV exported." });
    } catch (error) {
      setFeedback({ section: "export", text: error instanceof Error ? error.message : "Could not export applications.", error: true });
    } finally {
      setBusy("");
    }
  }

  function message(section: string) {
    if (feedback?.section !== section) return null;
    return <p role={feedback.error ? "alert" : "status"} className={`mt-3 text-sm ${feedback.error ? "text-red-700" : "text-teal-800"}`}>{feedback.text}</p>;
  }

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900 [color-scheme:light]">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <h1 className="text-4xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-2 text-sm text-slate-600">Your profile, pipeline and reminders</p>
        {loadError && <p role="alert" className="mt-4 text-sm text-red-700">{loadError} {!ready && <Link href="/login" className="underline">Log in</Link>}</p>}
        {!ready && !loadError && <p role="status" className="mt-4 text-sm text-slate-600">Loading settings…</p>}

        <div className="mt-6 grid gap-6">
          <Panel title="Profile" description="Personal details and job search preferences.">
            <form onSubmit={(event) => void save(event, "profile")}>
              <fieldset disabled={!ready || !!busy} className="grid gap-4 sm:grid-cols-2">
                {profileFields.map(([key, label, placeholder]) => (
                  <label key={key} className="text-sm font-medium">
                    {label}
                    <input type={key === "email" ? "email" : "text"} className={field} value={profile[key]} placeholder={placeholder}
                      onChange={(event) => setProfile({ ...profile, [key]: event.target.value })} />
                  </label>
                ))}
                <button type="submit" className={`${primary} justify-self-start`}>{busy === "profile" ? "Saving…" : "Save changes"}</button>
              </fieldset>
              {message("profile")}
            </form>
          </Panel>

          <Panel title="Pipeline stages" description="Rename stages, change their order, or add a new stage. Existing applications keep their stage.">
            <form onSubmit={(event) => void saveStages(event)}>
              <fieldset disabled={!ready || !!busy}>
                <ol className="divide-y divide-stone-200">
                  {editableStages.map((stage, index) => (
                    <li key={stage.value}
                      onDragOver={(event) => {
                        if (!draggingStage || draggingStage === stage.value) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        setDropTarget(stage.value);
                      }}
                      onDrop={(event) => {
                        if (!draggingStage) return;
                        event.preventDefault();
                        moveStage(editableStages.findIndex((item) => item.value === draggingStage), index);
                        finishDrag();
                      }}
                      className={`flex flex-wrap items-center gap-2 rounded-lg px-1 py-2.5 ${
                        dropTarget === stage.value ? "bg-teal-50 ring-1 ring-inset ring-teal-600" : ""
                      } ${draggingStage === stage.value ? "opacity-50" : ""}`}
                    >
                      <button
                        type="button"
                        draggable={ready && !busy}
                        aria-label={`Reorder ${stage.label || "new stage"}`}
                        title="Drag to reorder or use the arrow keys"
                        onDragStart={(event) => {
                          if (!ready || busy) { event.preventDefault(); return; }
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", stage.value);
                          setDraggingStage(stage.value);
                        }}
                        onDragEnd={finishDrag}
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                          event.preventDefault();
                          moveStage(index, index + (event.key === "ArrowUp" ? -1 : 1));
                        }}
                        className="grid size-8 shrink-0 cursor-grab place-items-center rounded-lg text-slate-500 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700 active:cursor-grabbing"
                      >
                        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-4">
                          {[3, 8, 13].map((y) => (
                            <g key={y}><circle cx="5" cy={y} r="1.2" /><circle cx="11" cy={y} r="1.2" /></g>
                          ))}
                        </svg>
                      </button>
                      <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${
                        stage.value === "Tawaran" ? "bg-teal-800" :
                          stage.value === "Disimpan" ? "border-2 border-teal-700" :
                            stageBadges[stage.value]?.dot ?? "bg-sky-700"
                      }`} />
                      {renaming === stage.value ? (
                        <input required maxLength={50} aria-label="Stage name" value={stage.label}
                          onChange={(event) => setStageDraft(editableStages.map((item) =>
                            item.value === stage.value ? { ...item, label: event.target.value } : item))}
                          className="min-w-24 flex-1 rounded-lg border border-stone-300 px-2 py-2 text-sm" />
                      ) : <span className="min-w-24 flex-1 break-words text-sm font-medium">{stage.label}</span>}
                      <span className="text-xs text-slate-600">{counts ? `${counts[stage.value] ?? 0} applications` : "—"}</span>
                      <div className="flex shrink-0 gap-1">
                        <button type="button"
                          aria-label={renaming === stage.value ? "Finish renaming" : `Rename ${stage.label}`}
                          title={renaming === stage.value ? "Finish renaming" : "Rename stage"}
                          aria-pressed={renaming === stage.value}
                          onClick={() => setRenaming(renaming === stage.value ? "" : stage.value)}
                          className="grid size-9 place-items-center rounded-lg border border-stone-300 text-slate-700 hover:bg-teal-50 aria-pressed:border-teal-700 aria-pressed:bg-teal-50"
                        >
                          <PencilIcon />
                        </button>
                        <button type="button"
                          aria-label={`Delete ${stage.label || "new stage"}`}
                          title={counts?.[stage.value] ? "Stage is in use" : "Delete stage"}
                          disabled={!!counts?.[stage.value]}
                          onClick={() => {
                            setStageDraft(editableStages.filter((item) => item.value !== stage.value));
                            if (renaming === stage.value) setRenaming("");
                          }}
                          className="grid size-9 place-items-center rounded-lg border border-stone-300 text-red-700 hover:bg-red-50 disabled:opacity-35"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondary} onClick={() => {
                    const value = `custom_${crypto.randomUUID()}`;
                    setStageDraft([...editableStages, { value, label: "" }]);
                    setRenaming(value);
                  }}>+ Add stage</button>
                  {stageDraft && <button type="submit" className={primary}>{busy === "stages" ? "Saving…" : "Save stages"}</button>}
                  {stageDraft && <button type="button" className={secondary} onClick={() => { setStageDraft(null); setRenaming(""); }}>Cancel</button>}
                </div>
              </fieldset>
              {message("stages")}
            </form>
          </Panel>

          <Panel title="Sources" description="Manage the choices in the Source field. Existing applications keep their saved source.">
            <form onSubmit={(event) => void saveSources(event)}>
              <fieldset disabled={!ready || !sources || !!busy} className="min-w-0">
                {sources && !editableSources.length && <p className="text-sm text-slate-600">No sources added.</p>}
                <ul className="divide-y divide-stone-200">
                  {editableSources.map((name, index) => (
                    <li key={index} className="flex items-center gap-2 py-2">
                      {editingSource === index ? (
                        <input aria-label="Source name" autoFocus value={name} maxLength={sourceNameLimit}
                          onChange={(event) => setSourceDraft(editableSources.map((item, position) => position === index ? event.target.value : item))}
                          className="min-h-10 min-w-0 flex-1 rounded-lg border border-stone-300 px-3 text-sm" />
                      ) : (
                        <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{name || "New source"}</span>
                      )}
                      <button type="button" aria-label={editingSource === index ? "Finish renaming" : `Rename ${name || "source"}`}
                        title={editingSource === index ? "Finish renaming" : "Rename source"} aria-pressed={editingSource === index}
                        onClick={() => setEditingSource(editingSource === index ? null : index)}
                        className="grid size-10 shrink-0 place-items-center rounded-lg border border-stone-300 text-slate-700 hover:bg-teal-50 aria-pressed:bg-teal-50">
                        <PencilIcon />
                      </button>
                      <button type="button" aria-label={`Remove ${name || "source"}`} title="Remove source"
                        onClick={() => {
                          setSourceDraft(editableSources.filter((_, position) => position !== index));
                          setEditingSource(null);
                        }}
                        className="grid size-10 shrink-0 place-items-center rounded-lg border border-stone-300 text-red-700 hover:bg-red-50">
                        <TrashIcon />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondary} disabled={editableSources.length >= sourceCountLimit} onClick={() => {
                    setSourceDraft([...editableSources, ""]);
                    setEditingSource(editableSources.length);
                  }}>+ Add source</button>
                  {sourceDraft && <button type="submit" className={primary}>{busy === "sources" ? "Saving…" : "Save sources"}</button>}
                  {sourceDraft && <button type="button" className={secondary} onClick={() => {
                    setSourceDraft(null);
                    setEditingSource(null);
                    setFeedback(null);
                  }}>Cancel</button>}
                </div>
              </fieldset>
              {message("sources")}
            </form>
          </Panel>

          <Panel title="Reminders" description="Save your preferences for interviews and follow-ups. Notifications and emails are not sent yet.">
            <form onSubmit={(event) => void save(event, "reminders")}>
              <fieldset disabled={!ready || !!busy}>
                <div className="divide-y divide-stone-200 border-b border-stone-200">
                  {reminderFields.map(([key, label, detail]) => (
                    <label key={key} className="flex cursor-pointer items-center justify-between gap-3 py-3">
                      <span>
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="block text-sm text-slate-600">{detail}</span>
                      </span>
                      <span className="relative shrink-0">
                        <input type="checkbox" role="switch" aria-label={label} checked={reminders[key]}
                          onChange={(event) => setReminders({ ...reminders, [key]: event.target.checked })}
                          className="peer sr-only" />
                        <span className="block h-6 w-11 rounded-full bg-stone-400 peer-checked:bg-teal-800 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-700 peer-focus-visible:ring-offset-2" />
                        <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
                      </span>
                    </label>
                  ))}
                </div>
                <label className="mt-4 block max-w-xs text-sm font-medium">
                  Remind me before an interview
                  <select className={field} value={reminders.lead} onChange={(event) => setReminders({ ...reminders, lead: event.target.value })}>
                    <option value="30">30 minutes</option><option value="60">1 hour</option>
                    <option value="1440">1 day</option><option value="2880">2 days</option>
                  </select>
                </label>
                <button type="submit" className={`mt-4 ${primary}`}>{busy === "reminders" ? "Saving…" : "Save reminders"}</button>
              </fieldset>
              {message("reminders")}
            </form>
          </Panel>

          <Panel title="Your data" description="Download a copy of your applications.">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div><p className="text-sm font-medium">Export applications</p><p className="mt-1 text-sm text-slate-600">Download every application as a CSV file.</p></div>
              <button type="button" disabled={!ready || !!busy} onClick={() => void exportApplications()} className={secondary}>{busy === "export" ? "Exporting…" : "Export CSV"}</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <div><p className="text-sm font-medium">Delete all data</p><p className="mt-1 text-sm text-slate-600">Bulk deletion is unavailable.</p></div>
              <button type="button" disabled className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-700 opacity-50">Delete all data</button>
            </div>
            {message("export")}
          </Panel>
        </div>
      </div>
    </main>
  );
}
