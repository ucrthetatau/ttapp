import type { DashboardEvent, DashboardEventsResponse } from "@ttapp/shared";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { useCard } from "./useCard.ts";
import { useNow } from "../common/useNow.ts";

const DAY_MS = 86_400_000;

// An all-day event arrives as a plain date (2026-12-01), which must be read as that day here,
// not as midnight in another timezone. A timed event arrives as a full timestamp.
function startOf(event: DashboardEvent): Date {
  if (event.allDay) {
    const [year, month, day] = event.start.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(event.start);
}

function endOf(event: DashboardEvent): Date {
  if (event.allDay) {
    const [year, month, day] = event.end.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(event.end);
}

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const timeOf = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

// "Today", then a short date ("Dec 5"). Tomorrow is a date like any other; the line under it
// says "Tomorrow".
function dateLabel(date: Date, now: Date): string {
  const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS);
  if (days === 0) return "Today";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// How far away the event is, live (the page's clock ticks every minute): "Now", "in 40 min",
// "in 3 h 20 min", "Tomorrow", "in 5 days". Past a day it counts calendar days, so an all-day
// event on Saturday says "in 5 days" however late in the day you look.
function countdown(event: DashboardEvent, now: Date): string {
  const start = startOf(event);
  if (start <= now && now < endOf(event)) return "Now";
  const days = Math.round((startOfDay(start) - startOfDay(now)) / DAY_MS);
  if (days >= 2) return `in ${days} days`;
  if (days === 1) return "Tomorrow";
  if (event.allDay) return "Today";
  const minutes = Math.max(
    1,
    Math.round((start.getTime() - now.getTime()) / 60_000),
  );
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `in ${hours} h` : `in ${hours} h ${rest} min`;
}

// "Theta Tau · All day", "Theta Tau · 5:00 PM", or "Theta Tau · Until 8:00 PM" while it is on.
function subtitle(event: DashboardEvent, now: Date): string {
  const start = startOf(event);
  const happening = start <= now && now < endOf(event);
  const when = event.allDay
    ? "All day"
    : happening
      ? `Until ${timeOf(endOf(event))}`
      : timeOf(start);
  return `${event.calendar} · ${when}`;
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

// A birthday gets a cake instead of a calendar. The same words the backend uses to tell a
// birthday from an ordinary event (features/dashboard/calendar.ts).
const BIRTHDAY = /\b(birthday|b-?day)s?\b/i;

function CakeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 21h16M5 21v-8h14v8M12 13V9M12 6V5.5" />
      <path d="M7 13c1 1.2 2.4 1.2 3.5 0 1.1 1.2 2.5 1.2 3.5 0 1 1.2 2.5 1.2 3 0" />
    </svg>
  );
}

// One event on the timeline: the date and how soon on the left, a dot on a line down the middle
// (gold and filled for the next event, quieter for the rest), and the title with its details.
function EventRow({
  event,
  now,
  next,
  last,
}: {
  event: DashboardEvent;
  now: Date;
  next: boolean;
  last: boolean;
}) {
  const soon = countdown(event, now);
  return (
    <li className={`flex gap-3 ${last ? "" : "pb-5"}`}>
      <div className="w-15 shrink-0 pt-0.5 text-right">
        <p className="text-[17px] leading-tight font-bold text-ink">
          {dateLabel(startOf(event), now)}
        </p>
        <p
          className={`text-[13px] tabular-nums ${soon === "Now" ? "font-semibold text-gold-400" : "text-ink/70"}`}
        >
          {soon}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-center">
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 items-center justify-center rounded-full ${
            next ? "bg-gold-400 text-maroon-900" : "bg-gold-tint text-gold-400"
          }`}
        >
          {BIRTHDAY.test(event.title) ? <CakeIcon /> : <CalendarIcon />}
        </span>
        {!last && (
          <span className="mt-1.5 -mb-5 w-0.5 flex-1 rounded-full bg-ink/15" />
        )}
      </div>
      <div className="min-w-0 flex-1 pt-px">
        <p className="text-lg leading-tight font-bold wrap-break-word text-ink">
          {event.title}
        </p>
        <p className="text-[15px] text-ink/70">{subtitle(event, now)}</p>
        {event.location && (
          <p className="truncate text-[15px] text-ink/70">{event.location}</p>
        )}
      </div>
    </li>
  );
}

// "Upcoming": the next few events across all calendars as a timeline in one card. The backend
// sends at most three, so the whole list is on the screen and there is nothing to open.
export default function EventsCard() {
  const { state } = useCard<DashboardEventsResponse>("/api/dashboard/events");
  const now = useNow();

  let body: React.ReactNode;
  if (state.status === "loading") {
    // Shaped like two timeline rows, so the page doesn't jump when the events arrive.
    body = (
      <div role="status" aria-label="Loading events" className="space-y-5">
        {[0, 1].map((row) => (
          <div key={row} className="flex gap-3">
            <Skeleton className="h-10 w-15 shrink-0" />
            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (state.status === "error") {
    body = (
      <p role="alert" className="text-sm text-bad">
        Events: {state.message}
      </p>
    );
  } else if (state.data.events.length === 0) {
    body = <p className="text-sm text-ink/70">No upcoming events.</p>;
  } else {
    const { events } = state.data;
    body = (
      <ul>
        {events.map((event, index) => (
          <EventRow
            key={`${event.start}-${event.title}-${index}`}
            event={event}
            now={now}
            next={index === 0}
            last={index === events.length - 1}
          />
        ))}
      </ul>
    );
  }

  const failed = state.status === "loaded" ? state.data.failed : [];

  return (
    <>
      <SectionTitle>Upcoming</SectionTitle>
      <section className="panel" aria-label="Upcoming events">
        {body}
      </section>
      {failed.length > 0 && (
        <p className="mt-2 px-1 text-xs text-ink/70">
          Couldn’t load: {failed.join(", ")}
        </p>
      )}
    </>
  );
}
