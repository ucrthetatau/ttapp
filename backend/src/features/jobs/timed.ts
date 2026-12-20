// Notifications that go out on a clock: birthdays at 12:00 AM and the day's events at 7:00 AM,
// both Pacific time. Supabase Cron calls POST /api/jobs/tick every 5 minutes; each tick asks
// "is anything due right now that has not gone out yet?". Before sending, a tick claims a key
// in scheduled_sends ("birthdays:2026-12-15"), so a repeated tick, a retry or a late wake-up
// can never send the same thing twice, and a tick that was missed is caught by the next one.
import type { DashboardEvent } from "@ttapp/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../common/db/client.ts";
import {
  dashboardSources,
  members,
  scheduledSends,
} from "../../common/db/schema.ts";
import {
  type Delivery,
  pushToAudience,
  pushToMember,
} from "../../common/push.ts";
import { notPotentialNewMember } from "../../common/pnm.ts";
import { isBirthday, readDay } from "../dashboard/calendar.ts";
import { pacificToday } from "../internships/stats.ts";

const ZONE = "America/Los_Angeles";
// When each one is due (hour of the day, Pacific), and the hour after which it is too stale to
// send ("your events today" at 3 PM is no use).
const BIRTHDAYS_AT = 0;
const EVENTS_AT = 7;
const EVENTS_UNTIL = 12;
// A calendar Google could not read is retried every tick for this long, then the message goes
// out with the calendars that did answer, so one broken calendar cannot hold everything back.
const RETRY_MINUTES = 30;
const MAX_LINES = 5;

/**
 * High priority, kept by the push service until `untilHour` Pacific today. These go out while
 * phones sleep: a normal-priority message can be held by an idle iPhone past the default one-hour
 * keep and then dropped unseen, which is how a midnight birthday went missing.
 */
export function wakingDelivery(minutes: number, untilHour: number): Delivery {
  return {
    urgency: "high",
    keepForSeconds: Math.max(60, (untilHour * 60 - minutes) * 60),
  };
}

/** Pacific date ("YYYY-MM-DD") and minutes since midnight there. */
export function pacificClock(now: Date): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { day: pacificToday(now), minutes: get("hour") * 60 + get("minute") };
}

// ---------------------------------------------------------------------------------------
// Names in birthday titles
// ---------------------------------------------------------------------------------------

// `Jan "Howie" Pascual (Gamma) BDAY` -> `Jan "Howie" Pascual`. Drops the chapter in brackets,
// the word birthday/bday and a trailing 's.
export function birthdayName(title: string): string {
  return title
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(birthday|b-?day)s?\b/gi, " ")
    .replace(/['’]s\b/gi, "")
    .replace(/[-–—:]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// The words of a name that identify a person: lowercase, no nickname in quotes.
const words = (name: string) =>
  name
    .replace(/["“”][^"“”]*["“”]/g, " ")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

type Person = { id: string; name: string | null };

/**
 * The member a birthday belongs to: first and last word of their name equal the first and last
 * word of the title's name (nicknames in quotes ignored). A one-word title needs a first name
 * only one member has. Nothing found means no match: that person simply gets the group message.
 */
export function findBirthdayMember(
  title: string,
  people: Person[],
): Person | null {
  const wanted = words(birthdayName(title));
  if (wanted.length === 0) return null;
  const matches = people.filter((person) => {
    const own = words(person.name ?? "");
    if (own.length === 0) return false;
    if (wanted.length === 1) return own[0] === wanted[0];
    return (
      own[0] === wanted[0] && own[own.length - 1] === wanted[wanted.length - 1]
    );
  });
  return matches.length === 1 ? matches[0] : null;
}

// ---------------------------------------------------------------------------------------
// Reading the calendars
// ---------------------------------------------------------------------------------------

type Day = Omit<DashboardEvent, "calendar">;

// Today's events from every calendar meant for this audience. `complete` is false when any
// calendar could not be read.
async function todaysEvents(
  audience: "brothers" | "pnm",
  day: string,
): Promise<{ events: Day[]; complete: boolean }> {
  const calendars = await db
    .select()
    .from(dashboardSources)
    .where(
      and(
        eq(dashboardSources.kind, "calendar"),
        inArray(dashboardSources.audience, [audience, "everyone"]),
      ),
    );
  const results = await Promise.allSettled(
    calendars.map((calendar) =>
      readDay(calendar.googleId, day, (instant) => pacificToday(instant)),
    ),
  );
  const events: Day[] = [];
  let complete = true;
  for (const result of results) {
    if (result.status === "fulfilled") events.push(...result.value);
    else complete = false;
  }
  return { events, complete };
}

// Records the key. True only for the one tick that got to insert it.
async function claim(key: string): Promise<boolean> {
  const rows = await db
    .insert(scheduledSends)
    .values({ key })
    .onConflictDoNothing()
    .returning({ key: scheduledSends.key });
  return rows.length > 0;
}

// Has this already gone out? Checked first so a done tick costs one cheap query, not Google.
async function alreadySent(key: string): Promise<boolean> {
  const rows = await db
    .select({ key: scheduledSends.key })
    .from(scheduledSends)
    .where(eq(scheduledSends.key, key));
  return rows.length > 0;
}

// ---------------------------------------------------------------------------------------
// Birthdays: right as the day turns over
// ---------------------------------------------------------------------------------------

async function sendBirthdays(day: string, minutes: number): Promise<string> {
  const key = `birthdays:${day}`;
  if (await alreadySent(key)) return "already sent";

  const { events, complete } = await todaysEvents("brothers", day);
  if (!complete && minutes - BIRTHDAYS_AT * 60 < RETRY_MINUTES) {
    return "a calendar could not be read, will retry";
  }
  const names = [
    ...new Set(
      events.filter((e) => isBirthday(e.title)).map((e) => e.title.trim()),
    ),
  ];
  if (!(await claim(key))) return "already sent";
  if (names.length === 0) return "no birthdays";

  const brothers = await db
    .select({ id: members.id, name: members.name })
    .from(members)
    .where(and(isNull(members.removedAt), notPotentialNewMember));
  const owners = names.flatMap((title) => {
    const owner = findBirthdayMember(title, brothers);
    return owner ? [owner] : [];
  });
  const shown = names.map(birthdayName).filter(Boolean);
  const list =
    shown.length <= 2 ? shown.join(" and ") : `${shown.length} brothers`;

  const everyone = await pushToAudience(
    "brothers",
    owners.map((owner) => owner.id),
    {
      title: shown.length === 1 ? "Birthday today" : "Birthdays today",
      body:
        shown.length <= 2
          ? `It's ${list}'s birthday. Wish them a happy one.`
          : `${list} have birthdays today. Check the calendar.`,
      url: "/",
      tag: `birthday-${day}`,
      alwaysShow: true, // nothing on the open page shows this, so never skip it
    },
    wakingDelivery(minutes, 24),
  );
  for (const owner of owners) {
    await pushToMember(
      owner.id,
      {
        title: "Happy birthday!",
        body: "The whole chapter is wishing you a great day.",
        url: "/",
        tag: `birthday-me-${day}`,
        alwaysShow: true,
      },
      wakingDelivery(minutes, 24),
    );
  }
  return `sent to ${everyone} devices, ${owners.length} greeted`;
}

// ---------------------------------------------------------------------------------------
// Events: the start of the day, 7:00 AM
// ---------------------------------------------------------------------------------------

function timeOf(event: Day): string {
  if (event.allDay) return "";
  return `${new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(event.start))} `;
}

/** The lines of the morning message: all-day events first, then by time, each once. */
export function eventLines(events: Day[]): string[] {
  const seen = new Set<string>();
  const unique = events
    .filter((event) => !isBirthday(event.title))
    .filter((event) => {
      const id = `${event.title}|${event.start}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) =>
      a.allDay !== b.allDay
        ? a.allDay
          ? -1
          : 1
        : Date.parse(a.start) - Date.parse(b.start),
    );
  const lines = unique
    .slice(0, MAX_LINES)
    .map((event) => `${timeOf(event)}${event.title}`);
  if (unique.length > MAX_LINES) {
    lines.push(`and ${unique.length - MAX_LINES} more`);
  }
  return lines;
}

async function sendEvents(
  audience: "brothers" | "pnm",
  day: string,
  minutes: number,
): Promise<string> {
  const key = `events-${audience}:${day}`;
  if (await alreadySent(key)) return "already sent";

  const { events, complete } = await todaysEvents(audience, day);
  if (!complete && minutes - EVENTS_AT * 60 < RETRY_MINUTES) {
    return "a calendar could not be read, will retry";
  }
  const lines = eventLines(events);
  if (!(await claim(key))) return "already sent";
  if (lines.length === 0) return "no events";

  const sent = await pushToAudience(
    audience,
    [],
    {
      title: "Today on the calendar",
      body: lines.join("\n"),
      url: "/",
      tag: `events-${audience}-${day}`,
      alwaysShow: true,
    },
    wakingDelivery(minutes, EVENTS_UNTIL),
  );
  return `sent to ${sent} devices`;
}

// ---------------------------------------------------------------------------------------
// The tick
// ---------------------------------------------------------------------------------------

/** What is due at this moment. Safe to call as often as you like. */
export async function runTick(now: Date = new Date()) {
  const { day, minutes } = pacificClock(now);
  const result: Record<string, string> = {};
  // Birthdays are due from midnight and stay true all day, so a missed tick still sends.
  if (minutes >= BIRTHDAYS_AT * 60) {
    result.birthdays = await sendBirthdays(day, minutes);
  }
  if (minutes >= EVENTS_AT * 60 && minutes < EVENTS_UNTIL * 60) {
    result.eventsBrothers = await sendEvents("brothers", day, minutes);
    result.eventsPnm = await sendEvents("pnm", day, minutes);
  }
  return result;
}
