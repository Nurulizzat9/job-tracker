export type ScreeningEntry = {
  kind: "AI screening" | "Screening call" | "Other screening";
  timing: "slot" | "deadline";
  date: string;
  time: string | null;
  url: string | null;
  notes: string | null;
  completedAt: string | null;
};

export type Screening = ScreeningEntry & { previous?: ScreeningEntry[] };

export function screeningTime(screening: ScreeningEntry) {
  const time = screening.time ? ` · ${screening.time}` : "";
  return screening.timing === "deadline" ? `Deadline${time}` : `Scheduled${time}`;
}
