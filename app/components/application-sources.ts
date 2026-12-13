"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export const defaultSources = ["LinkedIn", "JobStreet", "Hiredly", "Company site", "Referral", "Other"];
export const sourceNameLimit = 60;
export const sourceCountLimit = 50;

export function readApplicationSources(value: unknown) {
  if (!Array.isArray(value)) return defaultSources;

  const sources = new Map<string, string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const name = item.trim();
    const key = name.toLowerCase();
    if (name && name.length <= sourceNameLimit && !sources.has(key)) sources.set(key, name);
    if (sources.size === sourceCountLimit) break;
  }
  return [...sources.values()];
}

export function useApplicationSources() {
  const [sources, setSources] = useState<string[] | null>(null);

  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
      setSources(readApplicationSources(session?.user.user_metadata.application_sources));
    });
    return () => subscription.unsubscribe();
  }, []);

  return sources;
}
