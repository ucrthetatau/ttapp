// SRC's regular weekly hours (Student Rec Center Hours, from https://recreation.ucr.edu/hours),
// used to zero out the busy status outside open hours instead of showing a stale or zero-looking
// reading as if the gym were just quiet. Only the regular weekly schedule -- holiday closures
// and other one-off "Modified Hours" on that page are not accounted for (see the design doc).
//
// Minutes since midnight, Pacific time. Index 0 = Sunday, matching Intl's weekday numbering
// when read via "en-US" with { weekday: "short" } is avoided on purpose -- getDay()-style
// numbering is clearer here.
const HOURS: ({ open: number; close: number } | null)[] = [
  { open: 15 * 60, close: 23 * 60 }, // Sunday: 3pm - 11pm
  { open: 6 * 60 + 30, close: 23 * 60 }, // Monday: 6:30am - 11pm
  { open: 6 * 60 + 30, close: 23 * 60 }, // Tuesday
  { open: 6 * 60 + 30, close: 23 * 60 }, // Wednesday
  { open: 6 * 60 + 30, close: 23 * 60 }, // Thursday
  { open: 6 * 60 + 30, close: 19 * 60 }, // Friday: 6:30am - 7pm
  { open: 15 * 60, close: 19 * 60 }, // Saturday: 3pm - 7pm
];

/** Whether the SRC is open right now, by its regular weekly hours (Pacific time). */
export function isSrcOpenNow(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekdayShort = parts.find((p) => p.type === "weekday")!.value;
  const hour = Number(parts.find((p) => p.type === "hour")!.value);
  const minute = Number(parts.find((p) => p.type === "minute")!.value);

  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    weekdayShort,
  );
  const today = HOURS[day];
  if (!today) return false;
  const minutesNow = hour * 60 + minute;
  return minutesNow >= today.open && minutesNow < today.close;
}
