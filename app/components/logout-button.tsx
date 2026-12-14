"use client";

import { useId, useRef, useState } from "react";
import { MobileMenuIcon } from "./icons";
import { createClient } from "../../lib/supabase/client";

export default function LogoutButton({ variant = "nav" }: { variant?: "nav" | "menu" }) {
  const inMenu = variant === "menu";
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logOut() {
    if (busy) return;

    setBusy(true);
    setError("");
    try {
      const { error } = await createClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace("/login");
    } catch {
      setError("Could not log out. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className={inMenu ? "flex flex-col" : "flex items-center gap-2"}>
      <button type="button" disabled={busy} aria-haspopup="dialog" onClick={() => {
        setError("");
        dialog.current?.showModal();
        cancel.current?.focus();
      }}
        className={inMenu
          ? "flex min-h-14 w-full items-center gap-4 rounded-2xl px-4 text-left font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          : "rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"}>
        {inMenu && <MobileMenuIcon name="logout" />}
        Log out
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
        onCancel={(event) => { event.stopPropagation(); if (busy) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-stone-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/45">
        <div className="mb-3 grid size-10 place-items-center rounded-xl bg-red-50 text-red-700">
          <MobileMenuIcon name="logout" />
        </div>
        <h2 id={titleId} className="text-lg font-semibold">Log out of Jobtrack?</h2>
        <p id={descriptionId} className="mt-1 text-sm text-slate-600">You’ll need to sign in again to access your applications.</p>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button ref={cancel} type="button" disabled={busy} onClick={() => dialog.current?.close()}
            className="min-h-11 rounded-xl border border-stone-300 px-3 text-sm font-semibold hover:bg-stone-50 disabled:opacity-50">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={logOut}
            className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
            {busy ? "Logging out…" : "Log out"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
