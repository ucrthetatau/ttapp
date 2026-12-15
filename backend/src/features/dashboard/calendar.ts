// Reading upcoming events from Google Calendar. Events are only read, never stored: there is
// no events table, so the calendar stays the single place officers edit.
import type { DashboardEvent } from "@ttapp/shared";
import { cached, googleGet } from "./google.ts";

type GoogleEvent = {
  summary?: string;
  location?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

type CalendarRead = {
  name: string;
  events: Omit<DashboardEvent, "calendar">[];
};

function toEvent(item: GoogleEvent): Omit<DashboardEvent, "calendar"> | null {
  const start = item.start?.dateTime ?? item.start?.date;
  const end = item.end?.dateTime ?? item.end?.date;
  if (!start || !end) return null;
  return {
    title: item.summary?.trim() || "(No title)",
    start,
    end,
    allDay: !item.start?.dateTime,
    location: item.location?.trim() || null,
  };
}

// Birthdays have calendars of their own, so they are left off the main chapter calendar's list
// here. This matches "birthday", "bday" and "b-day" as whole words, in any capitals (a title like
// `Jan "Howie" Pascual (Gamma) BDAY`).
const BIRTHDAY = /\b(birthday|b-?day)s?\b/i;

// Calendars (by the label officers gave them on the setup page, ignoring capitals) that get the
// birthday filter. Every other calendar, including the birthday calendars, shows everything.
const WITHOUT_BIRTHDAYS = ["theta tau"];

/** True when this calendar should not list birthdays. */
export const hidesBirthdays = (label: string) =>
  WITHOUT_BIRTHDAYS.includes(label.trim().toLowerCase());

// When birthdays are being dropped, Google is asked for more events than are shown: the next few
// could all be birthdays, and cutting them out of just three would leave an empty list with real
// events right behind them.
const LOOKAHEAD_WITHOUT_BIRTHDAYS = 30;

// The next `max` events of one calendar. Events still in progress count as upcoming.
async function read(
  calendarId: string,
  max: number,
  withoutBirthdays = false,
): Promise<CalendarRead> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: "true", // repeating events appear one by one
    orderBy: "startTime",
    maxResults: String(withoutBirthdays ? LOOKAHEAD_WITHOUT_BIRTHDAYS : max),
    fields: "summary,items(summary,location,start,end)",
  });
  const body = (await googleGet(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
  )) as { summary?: string; items?: GoogleEvent[] };
  const events = (body.items ?? []).flatMap((item) => toEvent(item) ?? []);
  return {
    name: body.summary ?? "Calendar",
    events: (withoutBirthdays
      ? events.filter((event) => !BIRTHDAY.test(event.title))
      : events
    ).slice(0, max),
  };
}

// How many upcoming events the dashboard shows: the next three, as a timeline on Home. Each
// calendar is asked for this many, then the calendars are merged and cut again.
export const SHOWN_EVENTS = 3;

/**
 * Shared for a minute between members. Shows at most SHOWN_EVENTS, the most the dashboard shows.
 * `withoutBirthdays` drops birthday events (see hidesBirthdays) and is part of the cache key.
 */
export function readCalendar(calendarId: string, withoutBirthdays = false) {
  return cached(
    `calendar:${calendarId}:${withoutBirthdays ? "no-birthdays" : "all"}`,
    () => read(calendarId, SHOWN_EVENTS, withoutBirthdays),
  );
}

/** True for a birthday event (see BIRTHDAY above). */
export const isBirthday = (title: string) => BIRTHDAY.test(title);

/**
 * Every event happening on one Pacific calendar day ("YYYY-MM-DD"), for the clock-driven
 * notifications. All-day events count when the day falls inside them (their end is exclusive);
 * a timed event counts when it starts that day. Not cached: it runs a couple of times a day.
 */
export async function readDay(
  calendarId: string,
  day: string,
  dayOf: (instant: Date) => string,
): Promise<Omit<DashboardEvent, "calendar">[]> {
  const before = new Date(`${day}T00:00:00Z`);
  before.setUTCDate(before.getUTCDate() - 1);
  const after = new Date(`${day}T00:00:00Z`);
  after.setUTCDate(after.getUTCDate() + 2);
  const params = new URLSearchParams({
    timeMin: before.toISOString(),
    timeMax: after.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "100",
    fields: "items(summary,location,start,end)",
  });
  const body = (await googleGet(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
  )) as { items?: GoogleEvent[] };
  return (body.items ?? [])
    .flatMap((item) => toEvent(item) ?? [])
    .filter((event) =>
      event.allDay
        ? event.start <= day && day < event.end
        : dayOf(new Date(event.start)) === day,
    );
}

/** Fresh read for the save check. Throws GoogleError if the calendar can't be opened. */
export function checkCalendar(calendarId: string) {
  return read(calendarId, 1);
}
