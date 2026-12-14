"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { MobileMenuIcon } from "./icons";

type Metric = {
  title: string;
  caption: string;
  value: string | number;
  icon: "check" | "jobs" | "interviews";
  details: { label: string; value: string | number }[];
};

const shortcuts = [
  { label: "Contacts", icon: "contacts", href: "/contacts" },
  { label: "Documents", icon: "documents", href: "/documents" },
  { label: "Follow-ups", icon: "message", href: "#coming-up" },
  { label: "Insights", icon: "chart", href: "#sent-chart-title" },
] as const;
const displayDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});

export default function MobileOverview({ active, date, metrics }: { active: number; date: string; metrics: Metric[] }) {
  const carousel = useRef<HTMLUListElement>(null);
  const [selected, setSelected] = useState(0);

  function updateIndicator() {
    const list = carousel.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first) return;

    const step = (first.nextElementSibling as HTMLElement | null)?.offsetLeft;
    if (step !== undefined && step > first.offsetLeft) {
      setSelected(Math.min(metrics.length - 1, Math.round(list.scrollLeft / (step - first.offsetLeft))));
    }
  }

  function scrollToCard(index: number) {
    const list = carousel.current;
    const first = list?.firstElementChild as HTMLElement | null;
    const card = list?.children[index] as HTMLElement | undefined;
    if (!list || !first || !card) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: card.offsetLeft - first.offsetLeft, behavior: reducedMotion ? "instant" : "smooth" });
  }

  return (
    <div className="min-w-0 md:hidden">
      <div className="flex items-center justify-between gap-3 text-sm text-[#555d64]">
        <p className="font-medium">Active applications <strong className="font-bold text-[#1b1e20]">{active}</strong></p>
        <time dateTime={date}>{displayDate.format(new Date(date + "T00:00:00Z"))}</time>
      </div>
      <ul ref={carousel} onScroll={updateIndicator} aria-label="Overview metrics" tabIndex={0}
        className="relative -mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 scroll-px-4 [scrollbar-width:none] after:w-[8%] after:shrink-0 [&::-webkit-scrollbar]:hidden">
        {metrics.map(({ title, caption, value, icon, details }) => (
          <li key={title} className="w-[90%] shrink-0 snap-start overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="flex items-start justify-between gap-3 border-t-4 border-teal-700 px-4 pt-4 pb-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-tight text-slate-800">{title}</h2>
                <p className="mt-1 text-xs text-slate-600">{caption}</p>
                <p className="mt-2 font-sans text-[2.5rem] font-bold leading-none tracking-tight text-teal-950 tabular-nums">{value}</p>
              </div>
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${icon === "interviews" ? "bg-amber-50 text-amber-900" : "bg-teal-50 text-teal-800"}`}>
                <MobileMenuIcon name={icon} />
              </span>
            </div>
            <dl className="grid grid-cols-2 divide-x divide-teal-900/10 border-t border-teal-900/10 bg-teal-50/60 px-4 py-2.5">
              {details.map(({ label, value }) => (
                <div key={label} className="min-w-0 first:pr-2 last:pl-3">
                  <dt className="text-xs text-slate-600">{label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-teal-950 [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="-mt-1 flex justify-center" role="group" aria-label="Choose an overview card">
        {metrics.map(({ title }, index) => (
          <button key={title} type="button" aria-label={title} aria-pressed={selected === index} onClick={() => scrollToCard(index)}
            className="grid h-6 min-w-5 place-items-center rounded-full px-1 focus-visible:outline-2 focus-visible:outline-teal-700">
            <span className={`h-1.5 rounded-full ${selected === index ? "w-6 bg-teal-700" : "w-1.5 bg-stone-300"}`} />
          </button>
        ))}
      </div>
      <nav aria-label="Overview shortcuts" className="mt-1 grid grid-cols-4 gap-2">
        {shortcuts.map(({ label, icon, href }) => (
          <Link key={href} href={href} className="flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#dfddd7] bg-white px-0.5 text-center text-[11px] font-semibold min-[375px]:text-xs hover:bg-teal-50">
            <MobileMenuIcon name={icon} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
