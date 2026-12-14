"use client";

import Link from "next/link";
import { MobileMenuIcon, PencilIcon } from "../../components/icons";
import ScreeningForm from "../../components/screening-form";
import { isScreeningStage, screeningTime, type Screening } from "../../../lib/screening";
import { stageBadges, usePipelineStages } from "../../components/pipeline-stages";
import ApplicationContacts from "../../components/application-contacts";
import ApplicationDocuments from "../../components/application-documents";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createClient } from "../../../lib/supabase/client";

const closedStage = { value: "Closed", label: "Closed", badge: "bg-stone-200 text-stone-800" };

type Application = {
  title: string;
  company: string;
  location: string | null;
  work_type: string | null;
  job_url: string | null;
  employment_type: string | null;
  experience_level: string | null;
  salary_from: number | null;
  salary_to: number | null;
  requirements: string | null;
  description: string | null;
  status: string;
  is_closed: boolean;
  rejected_at: string | null;
  created_at: string;
  stage_reached_at: Record<string, string | null>;
  source: string | null;
  applied_date: string | null;
  next_step: string | null;
  follow_up_date: string | null;
  notes: string | null;
  screening?: Screening | null;
};

const outline = "inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-60";
const primary = "rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60";
const input = "mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-teal-700";
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const eventDateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const salaryFormat = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 });

function formatDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

function safeJobLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const detailPanel = "min-w-0 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 md:border-t-4 md:border-t-teal-700 md:shadow-sm";

function Card({ title, icon, children }: {
  title: string;
  icon: "message" | "interviews" | "chart" | "contacts" | "documents";
  children: ReactNode;
}) {
  return (
    <section className={detailPanel}>
      <div className="mb-4 flex items-center gap-3">
        <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
          <MobileMenuIcon name={icon} />
        </span>
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export default function ApplicationDetailsPage() {
  return (
    <main className="w-full min-w-0 flex-1 bg-[#f5f4f1] text-slate-900 [color-scheme:light] md:bg-stone-100">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
        <Suspense fallback={<p className="text-sm text-slate-600">Loading application…</p>}>
          <ApplicationDetailsRoute />
        </Suspense>
      </div>
    </main>
  );
}

function ApplicationDetailsRoute() {
  const { id } = useParams<{ id: string }>();
  return <ApplicationDetails key={id} id={id} />;
}

function ApplicationDetails({ id }: { id: string }) {
  const configuredStages = usePipelineStages();
  const stages = configuredStages.filter((stage) => stage.value !== "Ditolak")
    .map((stage) => ({ ...stage, badge: stageBadges[stage.value]?.color ?? "bg-sky-100 text-sky-900" }));
  const rejectedStage = {
    value: "Ditolak",
    label: configuredStages.find((stage) => stage.value === "Ditolak")?.label ?? "Rejected",
    badge: stageBadges.Ditolak.color,
  };
  const [application, setApplication] = useState<Application | null>();
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [screeningFormOpen, setScreeningFormOpen] = useState(false);
  const [note, setNote] = useState("");
  const stageList = useRef<HTMLOListElement>(null);
  const displayedStage = application?.status === "Ditolak" ? "Ditolak"
    : application?.is_closed ? "Closed" : application?.status;

  useEffect(() => {
    if (!displayedStage) return;
    const mobile = window.matchMedia("(width < 48rem)");

    function showCurrentStage() {
      const list = stageList.current;
      const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
      if (!mobile.matches || !list || !current) return;

      const viewport = list.getBoundingClientRect();
      const step = current.getBoundingClientRect();
      if (step.left >= viewport.left && step.right <= viewport.right) return;

      list.scrollTo({ left: list.scrollLeft + step.left - viewport.left - (viewport.width - step.width) / 2 });
    }

    showCurrentStage();
    mobile.addEventListener("change", showCurrentStage);
    return () => mobile.removeEventListener("change", showCurrentStage);
  }, [displayedStage, configuredStages]);

  useEffect(() => {
    let cancelled = false;

    async function loadDetails() {
      try {
        const { data, error } = await createClient()
          .from("applications")
          .select("*")
          .eq("id", id)
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!cancelled) setApplication(data);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Could not load application.");
      }
    }

    void loadDetails();
    return () => { cancelled = true; };
  }, [id]);

  async function save(changes: Partial<Application>, expected?: {
    status?: string;
    isClosed?: boolean;
    notes?: string | null;
    screening?: Screening | null;
  }) {
    if (isSaving) return false;
    setIsSaving(true);
    setSaveError("");

    try {
      let query = createClient().from("applications").update(changes).eq("id", id);
      if (expected?.status) query = query.eq("status", expected.status);
      if (expected?.isClosed !== undefined) query = query.eq("is_closed", expected.isClosed);
      if (expected?.screening === null) query = query.is("screening", null);
      else if (expected?.screening) query = query.eq("screening", JSON.stringify(expected.screening));
      if (expected?.notes === null) query = query.is("notes", null);
      else if (expected?.notes !== undefined) query = query.eq("notes", expected.notes);
      const { data, error } = await query.select("*").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("This application changed or is unavailable. Refresh the page and try again.");
      setApplication(data);
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save application.");
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!application || !note.trim()) return;
    const notes = [application.notes?.trim(), note.trim()].filter(Boolean).join("\n\n");
    if (await save({ notes }, { notes: application.notes })) setNote("");
  }

  if (!application) {
    return (
      <>
        <Link href="/applications" className="text-sm font-medium text-teal-800 hover:underline">← Back to Applications</Link>
        {loadError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">{loadError}</p>
        ) : (
          <p className="mt-4 text-sm text-slate-600">
            {application === undefined ? "Loading application…" : "Application not found."}
          </p>
        )}
      </>
    );
  }

  const isRejected = application.status === rejectedStage.value;
  const terminalStage = isRejected ? rejectedStage : application.is_closed ? closedStage : null;
  const pipeline = terminalStage ? [...stages, terminalStage] : stages;
  const stageIndex = stages.findIndex((stage) => stage.value === application.status);
  const currentStage = isRejected ? rejectedStage : stages[stageIndex];
  const nextStage = !application.is_closed && !isRejected && stageIndex >= 0 ? stages[stageIndex + 1] : undefined;
  const jobLink = safeJobLink(application.job_url);
  const requirements = application.requirements?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];
  const salaryFrom = application.salary_from;
  const salaryTo = application.salary_to;
  const salary = salaryFrom !== null && salaryTo !== null
    ? `RM ${salaryFormat.format(salaryFrom)}–${salaryFormat.format(salaryTo)} per month`
    : salaryFrom !== null
      ? `From RM ${salaryFormat.format(salaryFrom)} per month`
      : salaryTo !== null ? `Up to RM ${salaryFormat.format(salaryTo)} per month` : "—";
  const hasNextStep = !application.is_closed && Boolean(application.next_step || application.follow_up_date);
  const screening = application.screening;
  const atScreening = isScreeningStage(currentStage) || screening?.stage === application.status;
  const activeScreening = !application.is_closed && atScreening && screening && !screening.completedAt;
  const screenings = screening ? [...(screening.previous ?? []), screening] : [];
  const timeline = [
    ...(application.applied_date ? [{ key: "applied", kind: "applied", label: "Application sent", date: application.applied_date }] : []),
    ...screenings.flatMap((session, index) => [
      {
        key: `screening-${index}`, kind: "screening",
        label: `${session.kind} · ${screeningTime(session)}`, date: session.date,
      },
      ...(session.completedAt ? [{
        key: `screening-completed-${index}`, kind: "screening-completed",
        label: `${session.kind} completed`, date: session.completedAt,
      }] : []),
    ]),
    ...(isRejected ? [{ key: "rejected", kind: "rejected", label: "Rejected", date: application.rejected_at }] : []),
    ...(hasNextStep ? [{ key: "next", kind: "next", label: application.next_step || "Follow up", date: application.follow_up_date }] : []),
  ];

  return (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
        <Link href="/applications" className="font-medium text-teal-800 hover:underline">Applications</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{application.title}, {application.company}</span>
      </nav>

      <header className="mt-3 flex flex-col gap-4 md:mt-4 md:flex-row md:items-center md:justify-between md:rounded-2xl md:border md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:bg-white md:p-5 md:shadow-sm">
        <div className="min-w-0">
          <h1 className="break-words text-[26px] font-bold leading-tight tracking-tight md:text-4xl md:font-semibold">{application.title}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <p className="break-words text-slate-600">{[application.company, application.location, application.work_type].filter(Boolean).join(" · ")}</p>
            {currentStage && (
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${currentStage.badge}`}>
                <span aria-hidden="true" className="size-2 rounded-full bg-current" />
                {currentStage.label}
              </span>
            )}
            {application.is_closed && <span className="text-slate-600">Closed</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0 md:flex-wrap">
          <Link href={`/applications/${id}/edit`} className={`${outline} min-h-12 md:min-h-0 ${isRejected ? "max-md:col-span-2" : ""}`}>
            <span className="mr-2 hidden text-teal-800 md:inline-flex"><PencilIcon /></span>
            Edit
          </Link>
          {!isRejected && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                const action = application.is_closed ? "Reopen" : "Close";
                if (!window.confirm(`${action} this application?`)) return;

                void save({ is_closed: !application.is_closed }, {
                  status: application.status,
                  isClosed: application.is_closed,
                });
              }}
              className={`${outline} min-h-12 md:min-h-0`}
            >
              {application.is_closed ? "Reopen" : "Close"}
            </button>
          )}
          {nextStage && (
            <button type="button" disabled={isSaving} onClick={() => {
              if (isScreeningStage(nextStage)) {
                setSaveError("");
                setScreeningFormOpen(true);
                return;
              }
              if (!window.confirm(`Move this application to ${nextStage.label}?`)) return;

              void save({ status: nextStage.value }, { status: application.status, isClosed: false });
            }} className={`${primary} min-h-12 [overflow-wrap:anywhere] max-md:col-span-2 md:min-h-0`}>
              Move to {nextStage.label}
            </button>
          )}
        </div>
      </header>

      {screeningFormOpen && (
        <ScreeningForm
          screening={screening?.completedAt && !atScreening ? null : screening}
          busy={isSaving}
          moving={!atScreening}
          onCancel={() => { setScreeningFormOpen(false); setSaveError(""); }}
          onSave={async (details) => {
            if (screening?.completedAt && !atScreening) {
              const { previous = [], ...completed } = screening;
              details = { ...details, previous: [...previous, completed] };
            }
            const status = atScreening ? application.status : nextStage?.value;
            if (!status) return;

            if (await save({ status, screening: { ...details, stage: status } }, {
              status: application.status, isClosed: false, screening,
            })) setScreeningFormOpen(false);
          }}
        />
      )}

      {isRejected && (
        <form
          className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200 bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("status");
            const stage = stages.find((option) => option.value === value);
            if (!stage || !window.confirm(`Reopen this application as ${stage.label}?`)) return;

            void save({ status: stage.value, is_closed: false }, {
              status: application.status,
              isClosed: true,
            });
          }}
        >
          <label className="min-w-0 flex-1 text-sm font-medium sm:max-w-xs">
            Stage after reopening
            <select name="status" defaultValue="" required disabled={isSaving} className={input}>
              <option value="" disabled>Choose a stage</option>
              {stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={isSaving} className={primary}>
            {isSaving ? "Saving…" : "Reopen"}
          </button>
        </form>
      )}

      {saveError && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{saveError}</p>}

      <div className="mt-5 flex items-center justify-between gap-3 md:hidden">
        <h2 className="text-sm font-semibold">Application stage</h2>
        <span aria-hidden="true" className="text-xs text-slate-600">Swipe to see stages</span>
      </div>
      <ol
        ref={stageList}
        tabIndex={0}
        aria-label="Application stage"
        className="mt-2 flex min-w-0 snap-x snap-proximity gap-1 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 scroll-px-2 focus-visible:outline-2 focus-visible:outline-teal-700 md:mt-6 md:grid md:grid-cols-3 md:gap-2 md:overflow-visible md:border-t-4 md:border-t-teal-700 md:p-3 md:shadow-sm lg:grid-cols-5"
      >
        {pipeline.map((stage, index) => {
          const current = stage.value === (terminalStage?.value ?? application.status);
          const pending = !isRejected && !current && stageIndex >= 0 && index > stageIndex;
          const appliedDate = stage.value === "Dipohon" ? application.applied_date : null;
          const timestamp = stage.value === "Disimpan"
            ? application.created_at
            : stage.value === "Ditolak"
              ? application.rejected_at
              : application.stage_reached_at[stage.value];
          const reached = Boolean(
            appliedDate || timestamp ||
            Object.hasOwn(application.stage_reached_at, stage.value) ||
            stage.value === application.status || stage.value === terminalStage?.value
          );
          const done = reached && !current && !pending;
          return (
            <li
              key={stage.value}
              aria-current={current ? "step" : undefined}
              className={`flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-2.5 max-md:w-[8.75rem] max-md:shrink-0 max-md:snap-start md:px-3 ${
                current ? "bg-amber-50 md:ring-1 md:ring-inset md:ring-amber-200" : "md:bg-stone-50"
              }`}
            >
              <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${
                done ? "border-teal-800 bg-teal-800 text-white" : current ? "border-amber-700 text-amber-700" : "border-stone-300"
              }`}>{done ? "✓" : current ? <span className="size-2 rounded-full bg-current" /> : null}</span>
              <div>
                <p className="text-sm font-semibold [overflow-wrap:anywhere]">{stage.label}</p>
                <p className={`mt-0.5 text-xs ${current ? "font-medium text-amber-900" : "text-slate-600"}`}>
                  {pending ? "Not Yet" : appliedDate ? (
                    <time dateTime={appliedDate}>{formatDate(appliedDate)}</time>
                  ) : timestamp ? (
                    <time dateTime={timestamp}>{eventDateFormat.format(new Date(timestamp))}</time>
                  ) : terminalStage?.value === stage.value ? (
                    "Date not recorded"
                  ) : current ? "Current" : done ? "Done" : "Not Yet"}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-5">
        <div className="grid min-w-0 gap-4">
          <section className={detailPanel}>
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-3">
                <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
                  <MobileMenuIcon name="jobs" />
                </span>
                <h2 className="text-lg font-semibold">Job spec</h2>
              </div>
              {jobLink && <a href={jobLink} target="_blank" rel="noopener noreferrer" className={outline}>View original posting</a>}
            </header>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 text-sm md:rounded-xl md:border md:border-teal-900/10 md:bg-teal-50/50 md:p-4 xl:grid-cols-3">
              {[
                ["Employment", application.employment_type],
                ["Level", application.experience_level],
                ["Salary", salary],
                ["Source", application.source],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-semibold uppercase text-slate-600">{label}</dt>
                  <dd className="mt-1 break-words">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase text-slate-600">Key requirements</h3>
              {requirements.length ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {requirements.map((requirement, index) => (
                    <li key={index} className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium">{requirement}</li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-slate-600">—</p>}
            </div>
            <div className="mt-5 border-t border-stone-200 pt-4">
              <h3 className="text-xs font-semibold uppercase text-slate-600">Job description</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{application.description || "No job description saved."}</p>
            </div>
          </section>

          <Card title="Notes" icon="message">
            {application.notes && <p className="mb-4 whitespace-pre-wrap break-words rounded-xl bg-stone-50 p-4 text-sm leading-relaxed">{application.notes}</p>}
            <form onSubmit={saveNote}>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Add a note
                <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Write a note" className={`${input} font-normal normal-case text-slate-900`} />
              </label>
              <button type="submit" disabled={isSaving || !note.trim()} className={`${outline} mt-3`}>Save note</button>
            </form>
          </Card>
        </div>

        <aside aria-label="Application activity" className="grid min-w-0 gap-4">
          <Card title="Next up" icon="interviews">
            {!application.is_closed && atScreening && !screening && (
              <button type="button" disabled={isSaving} className={outline}
                onClick={() => { setSaveError(""); setScreeningFormOpen(true); }}>
                Add screening details
              </button>
            )}
            {screening && (
              <div className="mb-4 space-y-2 text-sm">
                <p className="font-semibold">{screening.kind}</p>
                <p className="text-slate-600">{formatDate(screening.date)} · {screeningTime(screening)}</p>
                {screening.notes && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{screening.notes}</p>}
                {safeJobLink(screening.url) && (
                  <a href={screening.url ?? undefined} target="_blank" rel="noopener noreferrer" className="block font-medium text-teal-800 underline">Open screening link</a>
                )}
                {screening.completedAt && <p className="font-medium text-teal-800">Completed {eventDateFormat.format(new Date(screening.completedAt))}</p>}
                {activeScreening && <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={isSaving} className={outline}
                    onClick={() => { setSaveError(""); setScreeningFormOpen(true); }}>
                    Edit screening
                  </button>
                  <button type="button" disabled={isSaving} className={primary} onClick={() => {
                    if (!window.confirm("Mark this screening as completed?")) return;
                    void save({ screening: { ...screening, completedAt: new Date().toISOString() } }, {
                      status: application.status, isClosed: false, screening,
                    });
                  }}>Mark completed</button>
                </div>}
              </div>
            )}
            {hasNextStep ? (
              <div className="flex flex-wrap items-center gap-3">
                {application.follow_up_date && (
                  <time dateTime={application.follow_up_date} className="shrink-0 rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
                    {formatDate(application.follow_up_date)}
                  </time>
                )}
                <p className="break-words text-sm font-semibold">{application.next_step || "Follow up"}</p>
              </div>
            ) : !screening && !(!application.is_closed && atScreening && !screening) && (
              <p className="text-sm text-slate-600">No next step scheduled.</p>
            )}
          </Card>

          <Card title="Timeline" icon="chart">
            {timeline.length ? (
              <ol className="pl-6 md:rounded-xl md:border md:border-teal-900/10 md:bg-teal-50/40 md:py-4 md:pr-4 md:pl-9">
                {timeline.map((event, index) => (
                  <li key={event.key} className="relative pb-4 text-sm last:pb-0">
                    {index < timeline.length - 1 && (
                      <span aria-hidden="true" className="absolute -left-[18px] top-[11px] h-full w-px -translate-x-1/2 bg-stone-200" />
                    )}
                    <span aria-hidden="true" className={`absolute -left-[18px] top-1.5 z-10 size-2.5 -translate-x-1/2 rounded-full ${
                      event.kind === "rejected" ? "bg-red-700" : (event.kind === "next" || event.kind === "screening") ? "border-2 border-amber-700 bg-white" : "bg-teal-700"
                    }`} />
                    <p className="break-words font-medium">{event.label}</p>
                    {event.date ? (
                      <time dateTime={event.date} className="text-slate-600">
                        {(event.kind === "rejected" || event.kind === "screening-completed") ? eventDateFormat.format(new Date(event.date)) : formatDate(event.date)}
                      </time>
                    ) : event.kind === "rejected" && <p className="text-slate-600">Date not recorded</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-slate-600">No timeline events yet.</p>}
          </Card>

          <Card title="Contact" icon="contacts">
            <ApplicationContacts applicationId={id} />
          </Card>
          <Card title="Documents" icon="documents">
            <ApplicationDocuments applicationId={id} />
          </Card>
        </aside>
      </div>
    </>
  );
}
