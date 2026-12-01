// Dates and times for the study room grid. The library works in Pacific time, so "today" is the
// library's today, whatever time zone the phone is in.

const LIBRARY_ZONE = "America/Los_Angeles";

/** The library's local day for a moment, as "2026-12-01". */
export function libraryDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LIBRARY_ZONE }).format(
    now,
  );
}

export type DayChoice = {
  date: string; // "2026-12-01"
  weekday: string; // "Tue", or "Today" for the first
  dayOfMonth: number;
};

/** The days the strip offers: today and the six after it. */
export function nextDays(now: Date, count = 7): DayChoice[] {
  const today = libraryDay(now);
  return Array.from({ length: count }, (_, index) => {
    // Noon UTC, so adding days and reading the weekday never slips to a neighbouring day.
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + index);
    return {
      date: d.toISOString().slice(0, 10),
      weekday:
        index === 0
          ? "Today"
          : d.toLocaleDateString("en-US", {
              weekday: "short",
              timeZone: "UTC",
            }),
      dayOfMonth: d.getUTCDate(),
    };
  });
}

/** "07:30" -> 450 (minutes since midnight). */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 450 -> "7:30 AM". */
export function clock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}

/** "07:30" -> "7:30" at the very start, "08:00" -> "8 AM"; other blocks have no label. */
export function hourLabel(time: string, first: boolean): string {
  const minutes = toMinutes(time);
  if (minutes % 60 === 0) {
    const h24 = Math.floor(minutes / 60);
    return `${h24 % 12 === 0 ? 12 : h24 % 12} ${h24 < 12 ? "AM" : "PM"}`;
  }
  return first ? clock(minutes).replace(" AM", "").replace(" PM", "") : "";
}

/** "just now", "1 min ago", "5 min ago", "2 hr ago": for "updated ... ". */
export function ago(from: Date, now: Date): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - from.getTime()) / 60_000),
  );
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} hr ago`;
}
