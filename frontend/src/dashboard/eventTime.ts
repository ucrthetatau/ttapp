import type { DashboardEvent } from "@ttapp/shared";

// Reading an event's times and saying how soon it is: shared by the Today card and the Upcoming
// card.
export const DAY_MS = 86_400_000;

// An all-day event arrives as a plain date (2026-12-01), which must be read as that day here,
// not as midnight in another timezone. A timed event arrives as a full timestamp.
export function startOf(event: DashboardEvent): Date {
  if (event.allDay) {
    const [year, month, day] = event.start.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(event.start);
}

export function endOf(event: DashboardEvent): Date {
  if (event.allDay) {
    const [year, month, day] = event.end.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(event.end);
}

export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const timeOf = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

// How far away the event is, live (the page's clock ticks every minute): "Now", "in 40 min",
// "in 3 h 20 min", "Tomorrow", "in 5 days". Past a day it counts calendar days, so an all-day
// event on Saturday says "in 5 days" however late in the day you look.
export function countdown(event: DashboardEvent, now: Date): string {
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
