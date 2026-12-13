"use client";

import { useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logOut() {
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
    <div className="flex items-center gap-2">
      <button type="button" disabled={busy} onClick={logOut}
        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50">
        Log out
      </button>
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
    </div>
  );
}
