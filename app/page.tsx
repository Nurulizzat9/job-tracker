"use client";

import Link from "next/link";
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
};

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function Home() {
  const stages = usePipelineStages();
  const [applications, setApplications] = useState<ApplicationSummary[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState("");
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"All" | "Active" | "Closed">("All");

  useEffect(() => {
    const today = new Date();
    const lastDay = new Date(today);
    lastDay.setDate(today.getDate() + 7);

    setDateRange({
      start: toDateKey(today),
      end: toDateKey(lastDay),
    });

    let cancelled = false;

    async function loadApplications() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("applications")
          .select("id, status, title, company, next_step, follow_up_date, location, applied_date, is_closed")
          .order("created_at", { ascending: false });

        if (error) throw new Error(error.message);

        if (!cancelled) setApplications(data ?? []);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Something went wrong.",
          );
        }
      }
    }

    void loadApplications();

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

  const comingUp = records
    .flatMap((record) => {
      const date = record.follow_up_date;

      if (record.is_closed || !date || !dateRange || date < dateRange.start || date > dateRange.end) {
        return [];
      }

      return [{ ...record, date }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const barColors: Record<string, string> = {
    Disimpan: "bg-stone-400", Dipohon: "bg-teal-500", Saringan: "bg-teal-700",
    Temuduga: "bg-amber-600", Tawaran: "bg-teal-800", Ditolak: "bg-red-600",
  };
  const pipeline = stages.map(({ value: status, label }) => ({
    status, label, color: barColors[status] ?? "bg-sky-600",
    count: records.filter((record) => record.status === status).length,
  }));
  const counts = Object.fromEntries(pipeline.map(({ status, count }) => [status, count]));
  const { Disimpan: saved = 0, Dipohon: applied = 0, Saringan: screening = 0, Temuduga: interview = 0, Tawaran: offer = 0, Ditolak: rejected = 0 } = counts;
  const customSent = records.filter((record) => record.status.startsWith("custom_") && record.applied_date).length;
  const maxStageCount = Math.max(1, ...pipeline.map((stage) => stage.count));

  const summaryCards = [
    {
      label: "Applications sent",
      value: applied + screening + interview + offer + rejected + customSent,
      detail: `${saved} saved to apply`,
    },
    {
      label: "Active conversations",
      value: screening + interview + offer,
      detail: `${screening} screening · ${interview} interview · ${offer} offer`,
    },
    {
      label: "Interviews scheduled",
      value: "—",
      detail: "Interview dates not recorded yet",
    },
    {
      label: "Response rate",
      value: "—",
      detail: "Employer responses not tracked yet",
    },
  ];

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-4xl font-semibold tracking-tight">Job Tracker</h1>

          <Link
            href="/applications/new"
            className="rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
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
            <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {summaryCards.map(({ label, value, detail }) => (
                <div key={label} className="rounded-2xl border border-stone-200 bg-white p-5">
                  <dt className="text-sm font-medium text-slate-600">{label}</dt>
                  <dd className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
                    {value}
                    <span className="mt-2 block text-sm font-normal tracking-normal text-slate-600">
                      {detail}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section
                aria-labelledby="pipeline-heading"
                className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
              >
                <h2 id="pipeline-heading" className="text-lg font-semibold">
                  Pipeline
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Where every application stands right now
                </p>

                <ul className="mt-5 space-y-3">
                  {pipeline.map(({ status, label, color, count }) => (
                    <li
                      key={status}
                      className="grid grid-cols-[5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm"
                    >
                      <span>{label}</span>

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

              <section
                aria-labelledby="coming-up-heading"
                className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
              >
                <h2 id="coming-up-heading" className="text-lg font-semibold">
                  Coming up
                </h2>
                <p className="mt-1 text-sm text-slate-600">Next 8 days</p>

                {comingUp.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-600">
                    No next steps scheduled in this period.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {comingUp.map((item) => (
                      <li key={item.id} className="flex items-start gap-3">
                        <time
                          dateTime={item.date}
                          className="shrink-0 rounded-xl bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800"
                        >
                          {new Intl.DateTimeFormat("en-MY", {
                            day: "numeric",
                            month: "short",
                            timeZone: "UTC",
                          }).format(new Date(item.date + "T00:00:00Z"))}
                        </time>

                        <div>
                          <p className="text-sm font-semibold">
                            {item.next_step?.trim() || "Follow up"}
                          </p>
                          <p className="text-sm text-slate-600">
                            {item.company} · {item.title}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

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
                    onChange={(event) => setSearch(event.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm sm:w-60"
                  />

                  <div role="group" aria-label="Filter applications" className="flex flex-wrap gap-2">
                    {(["All", "Active", "Closed"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={view === option}
                        onClick={() => setView(option)}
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
                      {visibleApplications.map((record) => (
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
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}