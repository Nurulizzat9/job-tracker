"use client";

import Link from "next/link";
import LogoutButton from "./logout-button";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { profileFields, readProfile, type Profile } from "../../lib/profile";
import { isScreeningStage, type Screening } from "../../lib/screening";
import { Field, inputClass } from "./application-form";
import { MobileMenuIcon, SettingsIcon } from "./icons";
import { usePipelineStages } from "./pipeline-stages";

type Notice = { key: string; href: string; title: string; detail: string; date: string; time: string | null };
const displayDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const malaysiaDate = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kuala_Lumpur" });
const iconButton = "grid size-11 shrink-0 place-items-center rounded-full border border-stone-200 bg-white text-slate-700 hover:border-teal-700 focus-visible:outline-2 focus-visible:outline-teal-700";
const mobileProfileFields = [
  profileFields[0],
  ["preferredName", "Preferred name", "Name shown in the greeting"],
  ...profileFields.slice(1),
] as const;

function readSeenNotifications(storageKey: string) {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

export default function AccountControls() {
  const stages = usePipelineStages();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [readState, setReadState] = useState<{ userId: string; keys: string[] } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [panel, setPanel] = useState<"profile" | "notifications">("profile");
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const request = useRef<AbortController | null>(null);

  const storageKey = userId ? `jobtrack:read-notifications:${userId}` : null;
  const readKeys = new Set(readState && readState.userId === userId ? readState.keys : []);
  const unread = notices?.filter((notice) => !readKeys.has(notice.key)).length ?? 0;

  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
      setProfile(session ? readProfile(session.user) : null);
      const id = session?.user.id ?? null;
      setUserId(id);
      if (id) {
        const keys = readSeenNotifications(`jobtrack:read-notifications:${id}`);
        setReadState((current) => current?.userId === id ? current : { userId: id, keys });
      } else {
        setReadState(null);
        setNotices(null);
      }
    });
    return () => {
      subscription.unsubscribe();
      request.current?.abort();
    };
  }, []);

  const firstName = profile?.preferredName.trim() || profile?.fullName.trim().split(/\s+/)[0];

  function openProfile() {
    if (!profile || dialog.current?.open) return;
    setDraft(profile);
    setProfileError("");
    setPanel("profile");
    dialog.current?.showModal();
  }

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setNoticeError(false);
    const start = malaysiaDate.format(new Date());
    const lastDay = new Date(start + "T00:00:00Z");
    lastDay.setUTCDate(lastDay.getUTCDate() + 7);
    const end = lastDay.toISOString().slice(0, 10);

    try {
      const supabase = createClient();
      const [applications, interviews] = await Promise.all([
        supabase.from("applications").select("id,title,company,status,next_step,follow_up_date,screening")
          .eq("is_closed", false).abortSignal(controller.signal),
        supabase.from("interviews").select("id,application_id,round,interview_date,starts_at")
          .is("outcome", null).gte("interview_date", start).lte("interview_date", end).abortSignal(controller.signal),
      ]);
      if (applications.error || interviews.error) throw new Error("Could not load reminders.");

      const jobs = new Map((applications.data ?? []).map((job) => [job.id, job]));
      const reminders: Notice[] = [];
      for (const job of jobs.values()) {
        const href = `/applications/${job.id}`;
        if (job.follow_up_date && job.follow_up_date >= start && job.follow_up_date <= end) {
          const title = job.next_step?.trim() || "Follow up";
          reminders.push({ key: `follow-up-${job.id}-${job.follow_up_date}-${title}`, href, title, detail: job.company, date: job.follow_up_date, time: null });
        }
        const screening = job.screening as Screening | null;
        const stage = stages.find(({ value }) => value === job.status);
        if (screening && !screening.completedAt && screening.date <= end && (screening.stage === job.status || isScreeningStage(stage))) {
          reminders.push({ key: `screening-${job.id}-${screening.date}-${screening.time ?? ""}-${screening.kind}-${screening.timing}`, href, title: screening.kind, detail: job.company, date: screening.date, time: screening.time });
        }
      }
      for (const interview of interviews.data ?? []) {
        const job = jobs.get(interview.application_id);
        if (!job) continue;
        reminders.push({
          key: `interview-${interview.id}-${interview.interview_date}-${interview.starts_at}-${interview.round}`, href: `/interviews#interview-${interview.id}`, title: interview.round, detail: job.company,
          date: interview.interview_date, time: interview.starts_at.slice(0, 5),
        });
      }
      reminders.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
      if (!controller.signal.aborted) setNotices(reminders);
    } catch {
      if (!controller.signal.aborted) setNoticeError(true);
    }
  }, [stages, userId]);

  useEffect(() => {
    if (!userId || !pathname || ["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname)) return;
    function refresh() {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }

    const timer = window.setTimeout(refresh, 0);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      request.current?.abort();
    };
  }, [loadNotifications, pathname, userId]);

  useEffect(() => {
    if (!storageKey || !userId) return;
    const key = storageKey;
    const id = userId;
    function sync(event: StorageEvent) {
      if (event.key === key) setReadState({ userId: id, keys: readSeenNotifications(key) });
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey, userId]);

  function openNotifications() {
    if (!userId || dialog.current?.open) return;
    setPanel("notifications");
    dialog.current?.showModal();
    void loadNotifications();
  }

  function markRead(key: string) {
    if (storageKey && userId) {
      const keys = [...new Set([...readSeenNotifications(storageKey), ...readKeys, key])].slice(-300);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(keys));
      } catch {
        // The current session can still show the updated read state.
      }
      setReadState({ userId, keys });
    }
    dialog.current?.close();
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const updates = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()]));
    if (!updates.fullName) {
      setProfileError("Enter your full name.");
      return;
    }

    setSaving(true);
    setProfileError("");
    try {
      const supabase = createClient();
      const { data: { user }, error: readError } = await supabase.auth.getUser();
      if (readError || !user) throw new Error("Log in again to save your profile.");
      const stored = user.user_metadata.job_tracker_settings;
      const { data, error } = await supabase.auth.updateUser({
        data: { job_tracker_settings: { ...stored, profile: { ...stored?.profile, ...updates } } },
      });
      if (error || !data.user) throw new Error(error?.message || "Could not save your profile.");
      setProfile(readProfile(data.user));
      dialog.current?.close();
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex min-w-0 items-center gap-3 bg-[#f5f4f1] px-4 pt-5 text-slate-900 md:max-w-[15rem] md:shrink-0 md:gap-2 md:bg-white md:p-0">
        <button type="button" aria-label="Edit profile" aria-haspopup="dialog" disabled={!profile}
          className={`${iconButton} border-teal-100 bg-teal-50 text-teal-900 disabled:opacity-50`} onClick={openProfile}>
          {pathname === "/" && firstName
            ? <span aria-hidden="true" className="font-bold">{firstName.slice(0, 1).toUpperCase()}</span>
            : <MobileMenuIcon name="user" />}
        </button>
        <p className="min-w-0 flex-1 truncate text-lg font-bold md:hidden">{firstName ? `Hi, ${firstName}` : "Hi there"}</p>
        <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-haspopup="dialog"
          className={`${iconButton} relative`} disabled={!userId} onClick={openNotifications}>
          <MobileMenuIcon name="bell" />
          {unread > 0 && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white ring-2 ring-[#f5f4f1]">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
        <Link href="/settings" aria-label="Settings" title="Settings" aria-current={pathname === "/settings" ? "page" : undefined}
          className={`${iconButton} max-md:hidden aria-[current=page]:border-teal-700 aria-[current=page]:bg-teal-50`}>
          <SettingsIcon />
        </Link>
      </div>
      <dialog ref={dialog} aria-labelledby="mobile-sheet-title"
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="mobile-sheet fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-stone-200 bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-900 shadow-xl backdrop:bg-black/40 [color-scheme:light] md:inset-0 md:m-auto md:h-fit md:w-[min(90vw,30rem)] md:rounded-2xl md:p-6">
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-300 md:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="mobile-sheet-title" className="text-xl font-semibold">{panel === "profile" ? "Profile" : "Notifications"}</h2>
          <button type="button" aria-label="Close" className={iconButton} disabled={saving} onClick={() => dialog.current?.close()}>×</button>
        </div>
        {panel === "profile" && draft && (
          <form onSubmit={saveProfile}>
            <fieldset disabled={saving} className="grid gap-3">
              {mobileProfileFields.map(([key, label, placeholder]) => (
                <Field key={key} label={label}>
                  <input type={key === "email" ? "email" : "text"} required={key === "fullName"}
                    value={draft[key]} placeholder={placeholder} className={`${inputClass} text-base`}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                </Field>
              ))}
              {profileError && <p role="alert" className="text-sm text-red-700">{profileError}</p>}
              <button type="submit" className="mt-2 min-h-11 rounded-xl bg-teal-800 px-4 font-semibold text-white disabled:opacity-60">
                {saving ? "Saving…" : "Save changes"}
              </button>
            </fieldset>
          </form>
        )}
        {panel === "profile" && (
          <div className="mt-4 hidden rounded-xl border border-stone-200 md:block">
            <LogoutButton variant="menu" />
          </div>
        )}
        {panel === "notifications" && (
          noticeError ? <p role="alert" className="text-sm text-red-700">Could not load reminders.</p> :
          notices === null ? <p role="status" className="text-sm text-slate-600">Loading reminders…</p> :
          !notices.length ? <p className="text-sm text-slate-600">No upcoming reminders.</p> :
          <ul className="divide-y divide-stone-200">
            {notices.map(({ key, href, title, detail, date, time }) => (
              <li key={key}>
                <Link href={href} className="block py-3 text-sm" onClick={() => markRead(key)}>
                  <span className={`flex items-center gap-2 ${readKeys.has(key) ? "font-medium text-slate-600" : "font-semibold"}`}>
                    {!readKeys.has(key) && <span className="size-2 shrink-0 rounded-full bg-red-600"><span className="sr-only">Unread</span></span>}
                    {title}
                  </span>
                  <span className="block text-slate-600">{detail} · {displayDate.format(new Date(date + "T00:00:00Z"))}{time && `, ${time} MYT`}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  );
}
