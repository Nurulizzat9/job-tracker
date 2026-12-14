"use client";

import { useState } from "react";
import { MobileMenuIcon } from "./icons";

const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const periodButton = "min-h-10 rounded-lg border border-stone-300 px-3 text-sm font-medium hover:bg-stone-100 disabled:opacity-40";
type Mode = "Daily" | "Weekly";

function addDays(date: Date, offset: number) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + offset));
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function ApplicationsSentChart({ today, dates }: {
  today: string;
  dates: string[];
}) {
  const [mode, setMode] = useState<Mode>("Daily");
  const [offset, setOffset] = useState(0);
  const anchor = new Date(today + "T00:00:00Z");
  const monday = addDays(anchor, -((anchor.getUTCDay() + 6) % 7) + offset * 7);
  const monthStart = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + offset, 1));
  const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0));
  const bins = mode === "Daily"
    ? weekdays.map((label, index) => {
      const day = addDays(monday, index);
      return { label, start: day, end: day };
    })
    : [1, 8, 15, 22].map((day, index) => ({
      label: `Week ${index + 1}`,
      start: addDays(monthStart, day - 1),
      end: index === 3 ? monthEnd : addDays(monthStart, day + 5),
    }));
  const bars = bins.map(({ label, start, end }) => {
    const first = dateKey(start);
    const last = dateKey(end);
    return { label, count: dates.filter((date) => date >= first && date <= last).length, start, end };
  });
  const peak = Math.max(1, ...bars.map(({ count }) => count));
  const total = bars.reduce((sum, { count }) => sum + count, 0);
  const year = addDays(monday, 6).getUTCFullYear();
  const period = mode === "Daily"
    ? `${dateLabel.format(monday)} – ${dateLabel.format(addDays(monday, 6))} ${year}`
    : monthLabel.format(monthStart);

  return (
    <section aria-labelledby="sent-chart-title" className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 md:mt-6 md:border-t-4 md:border-t-teal-700 md:p-5 md:shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 md:grid">
            <MobileMenuIcon name="chart" />
          </span>
          <div>
            <h2 id="sent-chart-title" className="text-lg font-semibold">Applications sent</h2>
            <p className="text-sm text-slate-600 md:text-xs">Counted by date applied</p>
          </div>
        </div>
        <div role="group" aria-label="Chart view" className="inline-flex rounded-xl bg-stone-100 p-1 md:bg-teal-50">
          {(["Daily", "Weekly"] as const).map((option) => (
            <button key={option} type="button" aria-pressed={mode === option}
              onClick={() => { if (mode !== option) { setMode(option); setOffset(0); } }}
              className={`min-h-9 rounded-lg px-3 text-sm font-medium ${mode === option ? "bg-white text-teal-900 shadow-sm md:bg-teal-800 md:text-white" : "text-slate-600"}`}>
              {option}
            </button>
          ))}
        </div>
      </header>
      <div className="my-4 flex items-center justify-between gap-2">
        <div aria-live="polite">
          <p className="text-sm font-medium">{period}</p>
          <p className="text-xs text-slate-600">{total} sent</p>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label={mode === "Daily" ? "Previous week" : "Previous month"} className={periodButton}
            onClick={() => setOffset((value) => value - 1)}>‹</button>
          <button type="button" aria-label={mode === "Daily" ? "Next week" : "Next month"} className={periodButton}
            disabled={offset === 0} onClick={() => setOffset((value) => Math.min(0, value + 1))}>›</button>
        </div>
      </div>
      <ul className="grid gap-1 sm:gap-3 md:rounded-xl md:border md:border-teal-900/10 md:bg-teal-50/50 md:p-4" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
        {bars.map(({ label, count, start, end }) => (
          <li key={label} className="flex min-w-0 flex-col items-center gap-1 text-center" title={`${dateLabel.format(start)} – ${dateLabel.format(end)}`}>
            <div className="flex h-28 w-full flex-col justify-end border-b border-stone-200 px-1 sm:px-2 md:h-36 md:border-teal-900/15">
              <div aria-hidden="true" className="mx-auto w-full max-w-14 rounded-t-md bg-teal-700" style={{ height: `${count / peak * 75}%` }} />
              <span className="order-first pb-1 text-xs font-semibold tabular-nums">{count}<span className="sr-only"> sent on</span></span>
            </div>
            <span className="text-xs font-medium text-slate-600">{label}</span>
          </li>
        ))}
      </ul>
      {mode === "Weekly" && <p className="mt-3 text-xs text-slate-600">Weeks start on the 1st, 8th, 15th and 22nd. Week 4 runs to the end of the month.</p>}
    </section>
  );
}
