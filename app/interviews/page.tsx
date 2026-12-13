"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

type Application = { id: string; title: string; company: string; status: string; follow_up_date: string | null; is_closed: boolean };
type Task = { label: string; done: boolean };
type Interview = {
  id: string; application_id: string; round: string; interview_date: string;
  starts_at: string; ends_at: string | null; location: string | null;
  attendees: string | null; checklist: Task[]; outcome: string | null;
};

const card = "rounded-2xl border border-stone-200 bg-white p-5 sm:p-6";
const button = "rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50";
const primary = "rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60";
const input = "mt-1.5 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal";
const days = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const outcomes = ["Advanced", "Offer received", "Not selected", "Cancelled"];
const shortDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const fromKey = (date: string) => new Date(date + "T00:00:00Z");
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

export default function InterviewsPage() {
  const [today, setToday] = useState("");
  const [month, setMonth] = useState("");
  const [interviews, setInterviews] = useState<Interview[] | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    const localToday = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
    async function load() {
      try {
        const supabase = createClient();
        const [events, jobs] = await Promise.all([
          supabase.from("interviews").select("*").order("interview_date").order("starts_at"),
          supabase.from("applications").select("id,title,company,status,follow_up_date,is_closed").order("title"),
        ]);
        if (events.error || jobs.error) throw new Error((events.error ?? jobs.error)?.message);
        if (!active) return;
        setToday(localToday);
        setMonth(localToday.slice(0, 7));
        setInterviews(events.data ?? []);
        setApplications(jobs.data ?? []);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load interviews.");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const records = [...(interviews ?? [])].sort((a, b) =>
    a.interview_date.localeCompare(b.interview_date) || a.starts_at.localeCompare(b.starts_at));
  const upcoming = records.filter((item) => item.interview_date >= today && item.outcome === null);
  const past = records.filter((item) => item.interview_date < today || item.outcome !== null).reverse();
  const lastDay = today ? fromKey(today) : null;
  if (lastDay) lastDay.setUTCDate(lastDay.getUTCDate() + 7);
  const nextEight = lastDay ? upcoming.filter((item) => item.interview_date <= dateKey(lastDay)).length : 0;
  const first = month ? fromKey(month + "-01") : null;
  const calendar = first ? Array.from({ length: 42 }, (_, index) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1 - (first.getUTCDay() + 6) % 7 + index))) : [];
  const schedulableApplications = applications.filter((item) => item.status !== "Ditolak");
  const applicationById = new Map(applications.map((item) => [item.id, item]));
  const reminders = new Set(applications.filter((item) => !item.is_closed).map((item) => item.follow_up_date));
  const eventDates = new Set(records.filter((item) => item.outcome !== "Cancelled").map((item) => item.interview_date));

  function moveMonth(offset: number) {
    if (first) setMonth(dateKey(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + offset, 1))).slice(0, 7));
  }

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    if (!schedulableApplications.some((application) => application.id === read("application_id"))) {
      setFormError("Choose an application that has not been rejected.");
      return;
    }
    if (!read("round") || (read("ends_at") && read("ends_at") <= read("starts_at"))) {
      setFormError("Enter an interview round and an end time later than the start time.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const { data, error } = await createClient().from("interviews").insert({
        application_id: read("application_id"), round: read("round"),
        interview_date: read("interview_date"), starts_at: read("starts_at"),
        ends_at: read("ends_at") || null, location: read("location") || null,
        attendees: read("attendees") || null,
        checklist: read("checklist").split("\n").map((label) => label.trim()).filter(Boolean).map((label) => ({ label, done: false })),
      }).select().single();
      if (error) throw new Error(error.message);
      setInterviews((current) => [...(current ?? []), data]);
      setMonth(data.interview_date.slice(0, 7));
      form.reset();
      dialog.current?.close();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not schedule the interview.");
    } finally {
      setSaving(false);
    }
  }

  async function update(item: Interview, changes: Partial<Pick<Interview, "checklist" | "outcome">>) {
    if (updating) return;
    setUpdating(item.id);
    setActionError("");
    try {
      const { data, error } = await createClient().from("interviews").update(changes)
        .eq("id", item.id).select().single();
      if (error) throw new Error(error.message);
      setInterviews((current) => current?.map((record) => record.id === item.id ? data : record) ?? null);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update the interview.");
    } finally {
      setUpdating(null);
    }
  }

  return (
    <main className="w-full min-w-0 flex-1 bg-stone-100 text-slate-900 [color-scheme:light]">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">Interviews</h1>
            {interviews && <p className="mt-2 text-sm text-slate-600">{nextEight} scheduled in the next 8 days</p>}
            {interviews && applications.length > 0 && !schedulableApplications.length && (
              <p className="mt-1 text-sm text-slate-600">All applications are rejected. Add or reopen an application to schedule an interview.</p>
            )}
          </div>
          <button type="button" disabled={!interviews || !schedulableApplications.length} className={primary}
            onClick={() => { setFormError(""); dialog.current?.showModal(); }}>+ Schedule interview</button>
        </header>

        {loadError ? <p role="alert" className="mt-6 text-sm text-red-700">{loadError}</p> :
          !interviews ? <p role="status" className="mt-6 text-sm">Loading interviews…</p> : (
          <>
            {actionError && <p role="alert" className="mt-4 text-sm text-red-700">{actionError}</p>}
            <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section aria-labelledby="upcoming">
                <h2 id="upcoming" className="mb-4 text-lg font-semibold">Upcoming</h2>
                {!upcoming.length && <p className={`${card} text-sm text-slate-600`}>
                  {applications.length ? "No upcoming interviews." : <>Add an <Link className="text-teal-800 underline" href="/applications/new">application</Link> to schedule an interview.</>}
                </p>}
                <ul className="grid gap-4">
                  {upcoming.map((item) => {
                    const job = applicationById.get(item.application_id);
                    const date = fromKey(item.interview_date);
                    return (
                      <li key={item.id} className={card}>
                        <header className="flex flex-wrap items-center gap-3">
                          <time dateTime={item.interview_date} className="min-w-12 rounded-xl bg-amber-100 px-2.5 py-2 text-center text-amber-900">
                            <span className="block text-lg font-semibold leading-none">{date.getUTCDate()}</span>
                            <span className="text-xs">{new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(date)}</span>
                          </time>
                          <div className="min-w-0 flex-1">
                            <h3 className="break-words font-semibold">{item.round}</h3>
                            {job && <p className="text-sm text-slate-600">{job.title} · {job.company}</p>}
                          </div>
                          <Link href={`/applications/${item.application_id}`} className={button}>Open application</Link>
                        </header>
                        <div className="mt-5 grid gap-5 sm:grid-cols-2">
                          <dl className="grid grid-cols-[4rem_minmax(0,1fr)] content-start gap-3 text-sm">
                            <dt className="text-slate-600">When</dt>
                            <dd>{shortDate.format(date)}, {item.starts_at.slice(0, 5)}{item.ends_at && ` to ${item.ends_at.slice(0, 5)}`} MYT</dd>
                            <dt className="text-slate-600">Where</dt><dd className="break-words">{item.location || "Not set"}</dd>
                            <dt className="text-slate-600">With</dt><dd className="whitespace-pre-line break-words">{item.attendees || "Not set"}</dd>
                          </dl>
                          <div>
                            <h4 className="text-xs font-semibold uppercase text-slate-600">Prep checklist</h4>
                            {!item.checklist.length && <p className="mt-2 text-sm text-slate-600">No prep items.</p>}
                            <ul className="mt-2 space-y-2">
                              {item.checklist.map((task, index) => (
                                <li key={index}>
                                  <label className="flex items-start gap-2 text-sm">
                                    <input type="checkbox" checked={task.done} disabled={updating !== null} className="mt-0.5 size-4 accent-teal-800"
                                      onChange={(event) => void update(item, { checklist: item.checklist.map((entry, i) => i === index ? { ...entry, done: event.target.checked } : entry) })} />
                                    {task.label}
                                  </label>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {first && (
                <section aria-label="Interview calendar" className={card}>
                  <header className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{monthName.format(first)}</h2>
                    <div className="flex gap-1">
                      <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className={button}>‹</button>
                      <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className={button}>›</button>
                    </div>
                  </header>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {days.map((day) => <span key={day} className="py-2 text-xs font-semibold text-slate-600">{day}</span>)}
                    {calendar.map((date) => {
                      const key = dateKey(date);
                      const interview = eventDates.has(key);
                      const reminder = reminders.has(key);
                      return <time dateTime={key} key={key}
                        aria-label={`${shortDate.format(date)}${interview ? ", interview" : ""}${reminder ? ", reminder" : ""}${key === today ? ", today" : ""}`}
                        className={`grid h-9 place-items-center rounded-lg text-sm ${interview ? "bg-amber-700 font-semibold text-white" : reminder ? "bg-teal-100 font-semibold text-teal-900" : key.startsWith(month) ? "" : "text-slate-500"} ${key === today ? "ring-2 ring-inset ring-slate-900" : ""}`}>{date.getUTCDate()}</time>;
                    })}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3 border-t border-stone-200 pt-3 text-xs text-slate-600">
                    <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-sm bg-amber-700" />Interview</span>
                    <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-sm bg-teal-100 ring-1 ring-teal-700" />Reminder</span>
                    <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-sm border-2 border-slate-900" />Today</span>
                  </div>
                </section>
              )}
            </div>

            <section aria-labelledby="past-interviews" className={`mt-6 ${card}`}>
              <h2 id="past-interviews" className="text-lg font-semibold">Past interviews</h2>
              {!past.length ? <p className="mt-3 text-sm text-slate-600">No past interviews yet.</p> : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-stone-200">
                  <table className="w-full min-w-[35rem] text-left text-sm">
                    <thead className="bg-stone-50 text-xs uppercase text-slate-600">
                      <tr>{["Date", "Role", "Round", "Outcome"].map((label) => <th scope="col" key={label} className="px-4 py-3">{label}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {past.map((item) => {
                        const job = applicationById.get(item.application_id);
                        return <tr key={item.id}>
                          <td className="px-4 py-3"><time dateTime={item.interview_date}>{shortDate.format(fromKey(item.interview_date))}</time></td>
                          <th scope="row" className="px-4 py-3 font-medium">
                            {job && <Link className="hover:underline" href={`/applications/${item.application_id}`}>{job.title}<span className="block font-normal text-slate-600">{job.company}</span></Link>}
                          </th>
                          <td className="px-4 py-3">{item.round}</td>
                          <td className="px-4 py-3">
                            <select aria-label={`Outcome for ${item.round} on ${item.interview_date}`} value={item.outcome ?? ""} disabled={updating !== null}
                              onChange={(event) => void update(item, { outcome: event.target.value || null })}
                              className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.outcome === "Offer received" ? "bg-teal-800 text-white" : item.outcome === "Advanced" ? "bg-teal-100 text-teal-900" : "bg-stone-100 text-slate-700"}`}>
                              <option value="">Pending</option>
                              {outcomes.map((outcome) => <option key={outcome}>{outcome}</option>)}
                            </select>
                          </td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <dialog ref={dialog} aria-labelledby="schedule-title" onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[30rem] overflow-y-auto bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/40">
        <header className="flex items-start justify-between gap-3">
          <div><h2 id="schedule-title" className="text-2xl font-semibold">Schedule interview</h2><p className="mt-1 text-sm text-slate-600">Times are in Malaysia Time (MYT).</p></div>
          <button type="button" aria-label="Close schedule form" disabled={saving} className={button} onClick={() => dialog.current?.close()}>×</button>
        </header>
        <form onSubmit={schedule} className="mt-5 grid gap-4 text-sm font-medium">
          <label>Application<select name="application_id" className={input} defaultValue="" required>
            <option value="" disabled>Choose an application</option>
            {schedulableApplications.map((job) => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}
          </select></label>
          <label>Interview round<input name="round" className={input} placeholder="e.g. Technical interview" required /></label>
          <label>Date<input name="interview_date" type="date" className={input} required /></label>
          <div className="grid grid-cols-2 gap-3">
            <label>Start time<input name="starts_at" type="time" className={input} required /></label>
            <label>End time<input name="ends_at" type="time" className={input} /></label>
          </div>
          <label>Where<input name="location" className={input} placeholder="e.g. Google Meet or office address" /></label>
          <label>With<input name="attendees" className={input} placeholder="e.g. Daniel Lim, Recruiter" /></label>
          <label>Prep checklist<textarea name="checklist" className={input} rows={3} placeholder="Enter one item per line" /></label>
          {formError && <p role="alert" className="text-red-700">{formError}</p>}
          <footer className="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={button}>Cancel</button>
            <button type="submit" disabled={saving} className={primary}>{saving ? "Saving…" : "Schedule interview"}</button>
          </footer>
        </form>
      </dialog>
    </main>
  );
}
