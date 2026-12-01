import type { StudyRoom } from "@ttapp/shared";
import { clock, toMinutes } from "./days.ts";

// Where a member finishes a booking: the library's page for one room, opened with the picked
// day and start time already selected, so only the end time is left to choose. The page reads
// ?date=YYYY-MM-DD HH:MM (the space is sent as %20 and the colon as %3A). With just the day it
// opens on that day with nothing selected. Found by a member and checked on ucr.libcal.com on
// 2026-11-30; it is LibCal's behavior, not a documented one.
export function libcalRoomUrl(
  roomId: number,
  date: string,
  start: string,
): string {
  const when = encodeURIComponent(`${date} ${start}`);
  return `https://ucr.libcal.com/space/${roomId}?date=${when}`;
}

/** What a member picked: this room, at this half hour ("08:00"). */
export type Pick = { room: StudyRoom; start: string };

/**
 * How long the room stays free from the picked block: the blocks that follow it, as long as
 * each one is free and comes right after the one before.
 */
export function freeRun(
  room: StudyRoom,
  start: string,
): { until: string; minutes: number } {
  const free = new Set(room.slots.filter((s) => s.free).map((s) => s.start));
  let at = toMinutes(start);
  while (free.has(hhmm(at))) at += 30;
  return { until: clock(at), minutes: at - toMinutes(start) };
}

// 480 -> "08:00", the shape the library's blocks use.
function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 90 -> "1 hr 30 min", 60 -> "1 hr", 30 -> "30 min". */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h > 0 ? `${h} hr` : "", m > 0 ? `${m} min` : ""]
    .filter(Boolean)
    .join(" ");
}

/** "2026-12-01" -> "Tuesday, December 1". */
export function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
