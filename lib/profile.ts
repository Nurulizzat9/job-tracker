import type { User } from "@supabase/supabase-js";

export const profileFields = [
  ["fullName", "Full name", "Your name"],
  ["email", "Email", "you@example.com"],
  ["role", "Target role", "e.g. Data Analyst"],
  ["location", "Preferred location", "e.g. Kuala Lumpur or remote"],
] as const;

export type Profile = Record<(typeof profileFields)[number][0], string> & { preferredName: string };
export const emptyProfile: Profile = { fullName: "", preferredName: "", email: "", role: "", location: "" };

export function readProfile(user: User): Profile {
  const stored = user.user_metadata.job_tracker_settings?.profile;
  const text = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;

  return {
    fullName: text(stored?.fullName, text(user.user_metadata.full_name)),
    preferredName: text(stored?.preferredName),
    email: text(stored?.email, user.email ?? ""),
    role: text(stored?.role),
    location: text(stored?.location),
  };
}
