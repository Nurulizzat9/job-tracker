"use client";

import { useState } from "react";
import { MobileMenuIcon } from "./icons";
import { createClient } from "../../lib/supabase/client";

export default function LogoutButton({ variant = "nav" }: { variant?: "nav" | "menu" }) {
  const inMenu = variant === "menu";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logOut() {
    if (busy || !window.confirm("Log out of Jobtrack?")) return;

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
      <button type="button" disabled={busy} onClick={logOut}
        className={inMenu
          ? "flex min-h-14 w-full items-center gap-4 rounded-2xl px-4 text-left font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          : "rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"}>
        {inMenu && <MobileMenuIcon name="logout" />}
        Log out
      </button>
      {error && <span role="alert" className={inMenu ? "px-4 pb-3 text-sm text-red-700" : "text-sm text-red-700"}>{error}</span>}
    </div>
  );
}
