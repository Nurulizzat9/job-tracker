"use client";

import Link from "next/link";
import { MobileMenuIcon } from "./components/icons";
import MobileOverview from "./components/mobile-overview";
import ApplicationsSentChart from "./components/applications-sent-chart";
import { isScreeningStage, screeningTime, type Screening } from "../lib/screening";
import { usePipelineStages } from "./components/pipeline-stages";
import { StageBadge } from "./components/stage-badge";
import { useEffect, useState } from "react";
import { createClient } from "../lib/supabase/client";

type ApplicationSummary = {
  id: string;
  status: string;
  title: string;
  company: string;
  next_step: string | null;
  follow_up_date: string | null;
  location: string | null;
  applied_date: string | null;
  is_closed: boolean;
  screening?: Screening | null;
};

const applicationsPerPage = 5;
const pagingButton = "min-h-10 rounded-lg border border-stone-300 px-3 text-sm font-medium hover:bg-stone-50 disabled:opacity-40";

const applicationColumns = "id, status, title, company, next_step, follow_up_date, location, applied_date, is_closed";
const nextInterviewDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const malaysiaDate = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kuala_Lumpur",
});
const completedDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

type ScheduledInterview = { id: string; application_id: string; round: string; interview_date: string; starts_at: string };

type InterviewSummary = {
  count: number;
  events: ScheduledInterview[];
};

export default function Home() {
  const stages = usePipelineStages();
  const [applications, setApplications] = useState<ApplicationSummary[] | null>(
    null,
  );
  const [interviewSummary, setInterviewSummary] = useState<InterviewSummary | null>(null);
  const [interviewLoadError, setInterviewLoadError] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  } | null>(null);
  const [showAllComingUp, setShowAllComingUp] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"All" | "Active" | "Closed">("All");

  useEffect(() => {
    const start = malaysiaDate.format(new Date());
    const lastDay = new Date(start + "T00:00:00Z");
    lastDay.setUTCDate(lastDay.getUTCDate() + 7);
    const end = lastDay.toISOString().slice(0, 10);

    let cancelled = false;

    async function loadApplications() {
      try {
        const supabase = createClient();
        const result = await supabase.from("applications")
          .select(`${applicationColumns}, screening`)
          .order("created_at", { ascending: false })
          .overrideTypes<ApplicationSummary[], { merge: false }>();

        const { data, error } = result.error?.code === "42703"
          ? await supabase.from("applications").select(applicationColumns).order("created_at", { ascending: false })
          : result;

        if (error) throw new Error(error.message);

        if (!cancelled) {
          setDateRange({ start, end });
          setApplications(data ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Something went wrong.",
          );
        }
      }
    }

    async function loadInterviews() {
      try {
        const { data, count, error } = await createClient().from("interviews")
          .select("id, application_id, round, interview_date, starts_at", { count: "exact" })
          .is("outcome", null)
          .gte("interview_date", start).lte("interview_date", end)
          .order("interview_date").order("starts_at");

        if (error || count === null) throw new Error("Could not load interviews.");
        if (!cancelled) setInterviewSummary({ count, events: data ?? [] });
      } catch {
        if (!cancelled) setInterviewLoadError(true);
      }
    }

    void loadApplications();
    void loadInterviews();

    return () => {
      cancelled = true;
    };
  }, []);

  const records = applications ?? [];

  const query = search.trim().toLowerCase();

  const visibleApplications = records.filter((record) => {
    const matchesSearch =
      record.title.toLowerCase().includes(query) ||
      record.company.toLowerCase().includes(query);

    const matchesView =
      view === "All" || record.is_closed === (view === "Closed");

    return matchesSearch && matchesView;
  });

  const lastPage = Math.max(1, Math.ceil(visibleApplications.length / applicationsPerPage));
  const currentPage = Math.min(page, lastPage);
  const rowStart = (currentPage - 1) * applicationsPerPage;
  const pageApplications = visibleApplications.slice(rowStart, rowStart + applicationsPerPage);

  const interviewsByApplication = new Map<string, ScheduledInterview[]>();
  for (const event of interviewSummary?.events ?? []) {
    const events = interviewsByApplication.get(event.application_id) ?? [];
    events.push(event);
    interviewsByApplication.set(event.application_id, events);
  }

  const comingUp = records.flatMap((record) => {
    if (record.is_closed || !dateRange) return [];

    const interviews = interviewsByApplication.get(record.id) ?? [];
    const items = interviews.map((event) => ({
      key: `interview-${event.id}`, date: event.interview_date, href: `/interviews#interview-${event.id}`,
      name: event.round, detail: `${record.company} · ${event.starts_at.slice(0, 5)}`,
      color: "bg-amber-100 text-amber-900",
    }));
    const date = record.follow_up_date;
    const nextStep = record.next_step?.trim() || "Follow up";
    const matchesInterview = interviews.some((event) => event.interview_date === date && event.round.trim().toLowerCase() === nextStep.toLowerCase());
    if (!matchesInterview && date && date >= dateRange.start && date <= dateRange.end) {
      items.push({
        key: `${record.id}-next`, date, href: `/applications/${record.id}`,
        name: nextStep, detail: `${record.company} · ${record.title}`,
        color: "bg-[#e0edeb] text-[#0c544e]",
      });
    }

    const screening = record.screening;
    const atScreening = screening?.stage === record.status ||
      isScreeningStage(stages.find((stage) => stage.value === record.status) ?? { value: record.status, label: "" });
    if (atScreening && screening && !screening.completedAt && screening.date <= dateRange.end) {
      items.push({
        key: `${record.id}-screening`, date: screening.date, href: `/applications/${record.id}`,
        name: screening.kind, color: "bg-stone-200 text-slate-700",
        detail: `${record.company} · ${screening.date < dateRange.start ? "Overdue · " : ""}${screeningTime(screening)}`,
      });
    }

    return items;
  }).sort((a, b) => a.date.localeCompare(b.date));

  const completedScreenings = records.flatMap((record) => {
    const screening = record.screening;
    if (!screening) return [];

    return [...(screening.previous ?? []), screening].flatMap((session, index) => session.completedAt ? [{
      key: `${record.id}-${index}`, id: record.id, company: record.company, kind: session.kind, date: session.completedAt,
    }] : []);
  }).sort((a, b) => b.date.localeCompare(a.date));

  const barColors: Record<string, string> = {
    Disimpan: "bg-stone-400", Dipohon: "bg-teal-500", Saringan: "bg-teal-700",
    Temuduga: "bg-amber-600", Tawaran: "bg-teal-800", Ditolak: "bg-red-600",
  };
  const pipeline = stages.map(({ value: status, label }) => ({
    status, label, color: barColors[status] ?? "bg-sky-600",
    count: records.filter((record) => record.status === status).length,
  }));
  const stageByValue = new Map(stages.map((stage) => [stage.value, stage]));
  const active = { screening: 0, interview: 0, offer: 0 };
  let saved = 0;
  let sent = 0;
  let replied = 0;

  for (const record of records) {
    const stage = stageByValue.get(record.status);
    const label = stage?.label.trim().toLowerCase();
    const conversation = record.status === "Saringan" || isScreeningStage(stage) || record.screening?.stage === record.status
      ? "screening"
      : record.status === "Temuduga" || label === "interview"
        ? "interview"
        : record.status === "Tawaran" || label === "offer" ? "offer" : null;
    const rejected = record.status === "Ditolak" || label === "rejected";
    const hasReply = Boolean(conversation || rejected);

    if (record.status === "Disimpan" || label === "saved") {
      saved++;
      continue;
    }

    if (hasReply || record.status === "Dipohon" || label === "applied" || record.applied_date) sent++;
    if (hasReply) replied++;
    if (conversation && !rejected && !record.is_closed) active[conversation]++;
  }

  const nextInterview = interviewSummary?.events[0];
  const interviewDetail = interviewLoadError
    ? "Could not load schedule"
    : nextInterview
      ? `Next: ${nextInterviewDate.format(new Date(nextInterview.interview_date + "T00:00:00Z"))}, ${nextInterview.starts_at.slice(0, 5)} MYT`
      : interviewSummary ? "None in the next 8 days" : "Loading schedule…";
  const sentDates = records.flatMap((record) => record.applied_date ? [record.applied_date] : []);
  const maxStageCount = Math.max(1, ...pipeline.map((stage) => stage.count));

  const responseRate = `${sent ? Math.round(replied / sent * 100) : 0}%`;
  const eightWeeksAgo = dateRange ? new Date(dateRange.start + "T00:00:00Z") : null;
  if (eightWeeksAgo) eightWeeksAgo.setUTCDate(eightWeeksAgo.getUTCDate() - 55);
  const eightWeekStart = eightWeeksAgo?.toISOString().slice(0, 10);
  const recentSent = eightWeekStart && dateRange
    ? sentDates.filter((date) => date >= eightWeekStart && date <= dateRange.start).length : 0;

  const summaryCards = [
    {
      label: "Applications sent",
      icon: "check" as const,
      value: sent,
      detail: `${saved} saved to apply`,
    },
    {
      label: "Active conversations",
      icon: "jobs" as const,
      value: active.screening + active.interview + active.offer,
      detail: `${active.screening} screening · ${active.interview} interview · ${active.offer} offer`,
    },
    {
      label: "Interviews scheduled",
      icon: "interviews" as const,
      value: interviewSummary?.count ?? "—",
      detail: interviewDetail,
    },
    {
      label: "Response rate",
      icon: "chart" as const,
      value: responseRate,
      detail: sent ? `${replied} of ${sent} sent have replied` : "No applications sent yet",
    },
  ];

  return (
    <main className="w-full min-w-0 flex-1 bg-[#f5f4f1] text-[#1b1e20] md:bg-stone-100 md:text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
        <header className="hidden items-center justify-between gap-3 md:flex">
          <h1 className="text-4xl font-semibold tracking-tight">Job Tracker</h1>
          <Link
            href="/applications/new"
            aria-label="Add application"
            className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#106d65] text-white hover:bg-teal-900 md:inline-flex md:h-auto md:w-auto md:bg-teal-800 md:px-4 md:py-2.5 md:text-sm md:font-semibold"
          >
            + Add application
          </Link>
        </header>

        {loadError ? (
          <p role="alert" className="mt-6 text-sm text-red-700">
            Could not load the overview. {loadError}
          </p>
        ) : applications === null ? (
          <p className="mt-6 text-sm text-slate-600">Loading overview…</p>
        ) : (
          <>
            <h1 className="sr-only md:hidden">Job Tracker Overview</h1>
            {dateRange && (
              <MobileOverview date={dateRange.start} active={records.filter((record) => !record.is_closed && record.status !== "Ditolak").length}
                metrics={[
                  { title: "Applications sent", caption: "Last 8 weeks", value: recentSent, icon: "check", details: [
                    { label: "Response rate · all time", value: responseRate },
                    { label: "Saved for later", value: saved },
                  ] },
                  { title: "Active conversations", caption: "Open applications", value: active.screening + active.interview + active.offer, icon: "jobs", details: [
                    { label: "Screening", value: active.screening },
                    { label: "Interview / Offer", value: `${active.interview} / ${active.offer}` },
                  ] },
                  { title: "Interviews scheduled", caption: "Next 8 days", value: interviewSummary?.count ?? "—", icon: "interviews", details: [
                    { label: "Next interview", value: nextInterview ? nextInterviewDate.format(new Date(nextInterview.interview_date + "T00:00:00Z")) : "—" },
                    { label: "Time (MYT)", value: nextInterview?.starts_at.slice(0, 5) ?? "—" },
                  ] },
                ]}
              />
            )}
            <dl className="mt-6 hidden grid-cols-4 gap-3 md:grid xl:gap-4">
              {summaryCards.map(({ label, icon, value, detail }) => (
                <div key={label} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-stone-200 border-t-4 border-t-teal-700 bg-white shadow-sm">
                  <div className="flex flex-1 flex-col px-3 pt-4 pb-3 lg:px-5">
                    <span className={`mb-3 grid size-10 place-items-center rounded-xl ${icon === "interviews" ? "bg-amber-50 text-amber-900" : "bg-teal-50 text-teal-800"}`}>
                      <MobileMenuIcon name={icon} />
                    </span>
                    <dt className="mb-1 text-sm font-semibold leading-tight text-slate-800">{label}</dt>
                    <dd className="mt-auto font-sans text-4xl font-bold leading-none tracking-tight text-teal-950 tabular-nums">{value}</dd>
                  </div>
                  <dd className="min-h-14 border-t border-teal-900/10 bg-teal-50/60 px-3 py-2.5 text-xs text-slate-600 lg:px-5">{detail}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 grid items-start gap-4 md:mt-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-stretch">
              <section
                id="coming-up"
                aria-labelledby="coming-up-heading"
                className="min-w-0 scroll-mt-4 rounded-[22px] border border-[#dfddd7] bg-white p-4 md:col-start-2 md:row-start-1 md:rounded-2xl md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:p-5 md:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
                      <MobileMenuIcon name="interviews" />
                    </span>
                    <div>
                      <h2 id="coming-up-heading" className="text-lg font-semibold">Coming up</h2>
                      <p className="hidden text-xs text-slate-600 md:block">Next 8 days and overdue screenings</p>
                    </div>
                  </div>
                  {comingUp.length > 3 && (
                    <button type="button" aria-expanded={showAllComingUp} aria-controls="overview-upcoming-items"
                      onClick={() => setShowAllComingUp(!showAllComingUp)} className="min-h-10 text-sm font-medium text-teal-800 md:hidden">
                      {showAllComingUp ? "Show less" : "See all"}
                    </button>
                  )}
                </div>

                {comingUp.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-600">
                    No next steps scheduled in this period.
                  </p>
                ) : (
                  <ul id="overview-upcoming-items" className="mt-4 space-y-3 md:space-y-4">
                    {comingUp.map((item, index) => (
                      <li key={item.key} className={`items-center gap-3 md:rounded-xl md:border md:border-stone-200 md:px-3 md:py-2 ${index < 3 || showAllComingUp ? "flex" : "hidden md:flex"}`}>
                        <time
                          dateTime={item.date}
                          className={`flex size-11 shrink-0 flex-col items-center justify-center rounded-xl md:h-auto md:w-auto md:flex-row md:gap-1 md:px-3 md:py-2 ${item.color}`}
                        >
                          <span className="text-base font-semibold leading-none md:text-sm">{Number(item.date.slice(8))}</span>
                          <span className="mt-0.5 text-xs leading-none md:mt-0 md:text-sm md:font-semibold">
                            {shortMonth.format(new Date(item.date + "T00:00:00Z"))}
                          </span>
                        </time>

                        <div className="min-w-0 [overflow-wrap:anywhere]">
                          <Link href={item.href} className="text-sm font-semibold hover:underline">{item.name}</Link>
                          <p className="text-sm text-slate-600">{item.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {completedScreenings.length > 0 && (
                  <details className="mt-4 border-t border-stone-200 pt-3">
                    <summary className="cursor-pointer text-sm font-semibold">Completed ({completedScreenings.length})</summary>
                    <ul className="mt-3 space-y-2.5">
                      {completedScreenings.map((item) => (
                        <li key={item.key} className="text-sm">
                          <Link href={`/applications/${item.id}`} className="font-semibold hover:underline">{item.kind} · {item.company}</Link>
                          <time dateTime={item.date} className="block text-slate-600">{completedDate.format(new Date(item.date))}</time>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>

              <section
                aria-labelledby="pipeline-heading"
                className="min-w-0 rounded-2xl border border-[#dfddd7] bg-white p-4 md:col-start-1 md:row-start-1 md:border-stone-200 md:border-t-4 md:border-t-teal-700 md:p-5 md:shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
                    <MobileMenuIcon name="chart" />
                  </span>
                  <div>
                    <h2 id="pipeline-heading" className="text-lg font-semibold">Pipeline</h2>
                    <p className="hidden text-xs text-slate-600 md:block">Where every application stands right now</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-3 md:rounded-xl md:border md:border-teal-900/10 md:bg-teal-50/50 md:p-3">
                  {pipeline.map(({ status, label, color, count }) => (
                    <li
                      key={status}
                      className="grid grid-cols-[minmax(0,5rem)_minmax(0,1fr)_2rem] items-center gap-2 text-sm md:gap-3"
                    >
                      <span className="[overflow-wrap:anywhere]">{label}</span>

                      <div aria-hidden="true" className="h-3 rounded-full bg-stone-100">
                        <div
                          className={`h-full rounded-full ${color}`}
                          style={{ width: `${(count / maxStageCount) * 100}%` }}
                        />
                      </div>

                      <span className="text-right font-semibold tabular-nums">{count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {dateRange && <ApplicationsSentChart today={dateRange.start} dates={sentDates} />}

            <section
              aria-labelledby="overview-applications"
              className="mt-6 min-w-0 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 md:border-t-4 md:border-t-teal-700 md:p-5 md:shadow-sm"
            >
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
                    <MobileMenuIcon name="jobs" />
                  </span>
                  <h2 id="overview-applications" className="text-lg font-semibold">Applications</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="overview-application-search" className="sr-only">
                    Search company or role
                  </label>
                  <input
                    id="overview-application-search"
                    type="search"
                    placeholder="Search company or role"
                    value={search}
                    onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-teal-700 sm:w-60 md:min-h-10"
                  />

                  <div role="group" aria-label="Filter applications" className="flex flex-wrap gap-2 md:gap-1 md:rounded-xl md:bg-teal-50 md:p-1">
                    {(["All", "Active", "Closed"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={view === option}
                        onClick={() => { setView(option); setPage(1); }}
                        className={`rounded-xl border px-3 py-2 text-sm font-medium md:rounded-lg md:border-transparent ${
                          view === option
                            ? "border-slate-900 bg-slate-900 text-white md:bg-teal-800"
                            : "border-stone-300 bg-white hover:bg-stone-50 md:bg-transparent md:hover:bg-white"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              </header>

              {visibleApplications.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">No matching applications.</p>
              ) : (
                <>
                <div className="mt-4 overflow-x-auto rounded-xl border border-stone-200">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <caption className="sr-only">Applications overview</caption>
                    <thead className="bg-stone-50 text-xs uppercase text-slate-600 md:bg-teal-50 md:text-teal-900">
                      <tr>
                        {["Role", "Location", "Stage", "Applied", "Next step"].map((label) => (
                          <th key={label} scope="col" className="px-4 py-3">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-stone-200">
                      {pageApplications.map((record) => (
                        <tr key={record.id} className="md:hover:bg-teal-50/50">
                          <th scope="row" className="px-4 py-3 font-semibold">
                            {record.title}
                            <span className="block font-normal text-slate-600">
                              {record.company}
                            </span>
                          </th>
                          <td className="px-4 py-3">{record.location || "—"}</td>
                          <td className="px-4 py-3">
                            <StageBadge status={record.status} />
                          </td>
                          <td className="px-4 py-3">{record.applied_date || "—"}</td>
                          <td className="px-4 py-3">
                            {record.next_step || (record.follow_up_date ? "Follow up" : "—")}
                            {record.follow_up_date && (
                              <time dateTime={record.follow_up_date} className="block text-slate-600">
                                {record.follow_up_date}
                              </time>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p aria-live="polite" className="text-sm text-slate-600">
                    Showing {rowStart + 1}–{rowStart + pageApplications.length} of {visibleApplications.length}
                  </p>
                  <nav aria-label="Applications pages" className="flex items-center gap-2">
                    <button type="button" disabled={currentPage === 1} className={pagingButton} onClick={() => setPage(currentPage - 1)}>Previous</button>
                    <span className="rounded-lg px-2 py-1 text-sm tabular-nums text-slate-600 md:bg-teal-50 md:text-teal-900">{currentPage} / {lastPage}</span>
                    <button type="button" disabled={currentPage === lastPage} className={pagingButton} onClick={() => setPage(currentPage + 1)}>Next</button>
                  </nav>
                </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}