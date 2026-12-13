"use client";

import Link from "next/link";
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

const dashboardDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeZone: "UTC",
});
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

type InterviewSummary = {
  count: number;
  next: { interview_date: string; starts_at: string } | null;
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
          .select("interview_date, starts_at", { count: "exact" })
          .is("outcome", null)
          .gte("interview_date", start).lte("interview_date", end)
          .order("interview_date").order("starts_at")
          .limit(1);

        if (error || count === null) throw new Error("Could not load interviews.");
        if (!cancelled) setInterviewSummary({ count, next: data?.[0] ?? null });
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

  const comingUp = records.flatMap((record) => {
    if (record.is_closed || !dateRange) return [];

    const items = [];
    const date = record.follow_up_date;
    if (date && date >= dateRange.start && date <= dateRange.end) {
      items.push({
        id: record.id, key: `${record.id}-next`, date,
        name: record.next_step?.trim() || "Follow up",
        detail: `${record.company} · ${record.title}`,
      });
    }

    const screening = record.screening;
    const atScreening = screening?.stage === record.status ||
      isScreeningStage(stages.find((stage) => stage.value === record.status) ?? { value: record.status, label: "" });
    if (atScreening && screening && !screening.completedAt && screening.date <= dateRange.end) {
      items.push({
        id: record.id, key: `${record.id}-screening`, date: screening.date,
        name: screening.kind,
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

  const nextInterview = interviewSummary?.next;
  const interviewDetail = interviewLoadError
    ? "Could not load schedule"
    : nextInterview
      ? `Next: ${nextInterviewDate.format(new Date(nextInterview.interview_date + "T00:00:00Z"))}, ${nextInterview.starts_at.slice(0, 5)} MYT`
      : interviewSummary ? "None in the next 8 days" : "Loading schedule…";
  const sentDates = records.flatMap((record) => record.applied_date ? [record.applied_date] : []);
  const maxStageCount = Math.max(1, ...pipeline.map((stage) => stage.count));

  const summaryCards = [
    {
      label: "Applications sent",
      value: sent,
      detail: `${saved} saved to apply`,
    },
    {
      label: "Active conversations",
      mobileLabel: "Active",
      value: active.screening + active.interview + active.offer,
      detail: `${active.screening} screening · ${active.interview} interview · ${active.offer} offer`,
      mobileDetail: `${active.screening} screening · ${active.interview} interview · ${active.offer} offer`,
    },
    {
      label: "Interviews scheduled",
      mobileLabel: "Interviews",
      value: interviewSummary?.count ?? "—",
      detail: interviewDetail,
    },
    {
      label: "Response rate",
      value: `${sent ? Math.round(replied / sent * 100) : 0}%`,
      detail: sent ? `${replied} of ${sent} sent have replied` : "No applications sent yet",
    },
  ];

  return (
    <main className="w-full min-w-0 flex-1 bg-[#f5f4f1] text-[#1b1e20] md:bg-stone-100 md:text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-8">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight md:text-4xl md:font-semibold">Job Tracker</h1>
            {dateRange && (
              <time dateTime={dateRange.start} className="mt-0.5 block text-sm text-slate-600 md:hidden">
                {dashboardDate.format(new Date(dateRange.start + "T00:00:00Z"))}
              </time>
            )}
          </div>

          <Link
            href="/applications/new"
            aria-label="Add application"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#106d65] text-white hover:bg-teal-900 md:h-auto md:w-auto md:bg-teal-800 md:px-4 md:py-2.5 md:text-sm md:font-semibold"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-5 md:hidden">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="hidden md:inline">+ Add application</span>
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
            <dl className="mt-4 grid grid-cols-2 gap-3 md:mt-6 md:gap-4 lg:grid-cols-4">
              {summaryCards.map(({ label, mobileLabel, value, detail, mobileDetail }) => (
                <div key={label} className="min-w-0 rounded-2xl border border-[#dfddd7] bg-white p-3.5 md:border-stone-200 md:p-5">
                  <dt className="text-sm font-medium text-slate-600">
                    <span className="md:hidden">{mobileLabel ?? label}</span>
                    <span className="hidden md:inline">{label}</span>
                  </dt>
                  <dd className="mt-0.5 text-[30px] font-semibold leading-tight tracking-tight tabular-nums md:mt-2 md:text-4xl">
                    {value}
                    <span className="mt-1 block text-xs font-normal tracking-normal text-slate-600 md:mt-2 md:text-sm">
                      <span className="md:hidden">{mobileDetail ?? detail}</span>
                      <span className="hidden md:inline">{detail}</span>
                    </span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 grid items-start gap-4 md:mt-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section
                aria-labelledby="coming-up-heading"
                className="min-w-0 rounded-2xl border border-[#dfddd7] bg-white p-4 md:border-stone-200 md:p-6 lg:col-start-2 lg:row-start-1"
              >
                <h2 id="coming-up-heading" className="text-lg font-semibold">
                  Coming up
                </h2>
                <p className="mt-1 hidden text-sm text-slate-600 md:block">Next 8 days and overdue screenings</p>

                {comingUp.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-600">
                    No next steps scheduled in this period.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3 md:space-y-4">
                    {comingUp.map((item) => (
                      <li key={item.key} className="flex items-start gap-3">
                        <time
                          dateTime={item.date}
                          className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-[#e0edeb] text-[#0c544e] md:h-auto md:w-auto md:flex-row md:gap-1 md:px-3 md:py-2"
                        >
                          <span className="text-base font-semibold leading-none md:text-sm">{Number(item.date.slice(8))}</span>
                          <span className="mt-0.5 text-xs leading-none md:mt-0 md:text-sm md:font-semibold">
                            {shortMonth.format(new Date(item.date + "T00:00:00Z"))}
                          </span>
                        </time>

                        <div>
                          <Link href={`/applications/${item.id}`} className="text-sm font-semibold hover:underline">{item.name}</Link>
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
                className="min-w-0 rounded-2xl border border-[#dfddd7] bg-white p-4 md:border-stone-200 md:p-6 lg:col-start-1 lg:row-start-1"
              >
                <h2 id="pipeline-heading" className="text-lg font-semibold">
                  Pipeline
                </h2>
                <p className="mt-1 hidden text-sm text-slate-600 md:block">
                  Where every application stands right now
                </p>

                <ul className="mt-5 space-y-3">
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
              className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
            >
              <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="overview-applications" className="text-lg font-semibold">
                  Applications
                </h2>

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
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm sm:w-60"
                  />

                  <div role="group" aria-label="Filter applications" className="flex flex-wrap gap-2">
                    {(["All", "Active", "Closed"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={view === option}
                        onClick={() => { setView(option); setPage(1); }}
                        className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                          view === option
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-stone-300 bg-white hover:bg-stone-50"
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
                    <thead className="bg-stone-50 text-xs uppercase text-slate-600">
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
                        <tr key={record.id}>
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
                    <span className="text-sm tabular-nums text-slate-600">{currentPage} / {lastPage}</span>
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