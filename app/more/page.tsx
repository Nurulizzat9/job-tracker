"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { MobileMenuIcon, SettingsIcon } from "../components/icons";
import LogoutButton from "../components/logout-button";

export default function MorePage() {
  const [documentCount, setDocumentCount] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDocumentCount() {
      try {
        const { count, error } = await createClient()
          .from("documents")
          .select("id", { count: "exact", head: true })
          .abortSignal(controller.signal);

        if (!error && !controller.signal.aborted) setDocumentCount(count);
      } catch {
        // Keep the Documents link usable if the count is unavailable.
      }
    }

    void loadDocumentCount();
    return () => controller.abort();
  }, []);

  const documentSummary = documentCount === null
    ? "Resumes and other files"
    : `${documentCount} ${documentCount === 1 ? "file" : "files"}`;

  return (
    <main className="flex-1 bg-[#f5f4f1] px-4 py-5 text-[#1b1e20]">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-4 text-[26px] font-bold leading-tight">More</h1>
        <div className="divide-y divide-[#eeece8] rounded-2xl border border-[#dfddd7] bg-white">
          <Link href="/documents" className="flex min-h-14 items-center gap-4 rounded-t-2xl px-4 py-2 hover:bg-stone-50">
            <MobileMenuIcon name="documents" />
            <span className="flex-1">
              <span className="block font-medium">Documents</span>
              <span className="block text-sm text-[#555d64]">{documentSummary}</span>
            </span>
            <MobileMenuIcon name="chevron" />
          </Link>
          <Link href="/settings" className="flex min-h-14 items-center gap-4 rounded-b-2xl px-4 py-2 hover:bg-stone-50">
            <SettingsIcon />
            <span className="flex-1">
              <span className="block font-medium">Settings</span>
              <span className="block text-sm text-[#555d64]">Profile, stages and reminders</span>
            </span>
            <MobileMenuIcon name="chevron" />
          </Link>
        </div>
        <div className="mt-4 rounded-2xl border border-[#dfddd7] bg-white">
          <LogoutButton variant="menu" />
        </div>
      </div>
    </main>
  );
}
