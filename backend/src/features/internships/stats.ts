// The numbers: points, this week's points, the weekly streak and milestones. Pure functions of
// the saved dates, so the board is always computed fresh from the saved rows and can never
// disagree with them.
import { INTERNSHIP_STAGES, STAGE_POINTS } from "@ttapp/shared";
import type { InternshipStage, Milestone } from "@ttapp/shared";
import type { Application } from "./sheet.ts";

const ZONE = "America/Los_Angeles";

/** Today's date in Pacific time, "YYYY-MM-DD". The chapter's week follows the chapter's clock. */
export function pacificToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(now);
}

/** The Monday of the week a date falls in. Weeks run Monday to Sunday. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - sinceMonday);
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The date an application reached a stage, or null if it has not. */
export function stageDate(app: Application, stage: InternshipStage) {
  return app[stage];
}

/** All-time points: every stage an application reached earns its points. */
export function totalPoints(apps: Application[]): number {
  let total = 0;
  for (const app of apps) {
    for (const stage of INTERNSHIP_STAGES) {
      if (app[stage] !== null) total += STAGE_POINTS[stage];
    }
  }
  return total;
}

/** Points earned in the week that starts on `monday` (stages dated in that week). */
export function weekPoints(apps: Application[], monday: string): number {
  const sunday = addDays(monday, 6);
  let total = 0;
  for (const app of apps) {
    for (const stage of INTERNSHIP_STAGES) {
      const date = app[stage];
      if (date !== null && date >= monday && date <= sunday) {
        total += STAGE_POINTS[stage];
      }
    }
  }
  return total;
}

/** Applications sent in the week that starts on `monday`. */
export function weekApplications(apps: Application[], monday: string): number {
  const sunday = addDays(monday, 6);
  return apps.filter((a) => a.applied >= monday && a.applied <= sunday).length;
}

/**
 * Weeks in a row that met the goal. This week counts once it is met; until then it does not
 * break the streak (the week is not over), so the streak is counted back from last week.
 */
export function streak(apps: Application[], goal: number, today: string): number {
  const perWeek = new Map<string, number>();
  for (const app of apps) {
    const week = weekStart(app.applied);
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  const thisWeek = weekStart(today);
  let count = 0;
  let week = thisWeek;
  if ((perWeek.get(week) ?? 0) >= goal) count++;
  week = addDays(week, -7);
  while ((perWeek.get(week) ?? 0) >= goal) {
    count++;
    week = addDays(week, -7);
  }
  return count;
}

export function countsByStage(apps: Application[]): Record<InternshipStage, number> {
  const counts = { applied: 0, assessment: 0, interview: 0, offer: 0 };
  for (const app of apps) {
    for (const stage of INTERNSHIP_STAGES) if (app[stage] !== null) counts[stage]++;
  }
  return counts;
}

export function milestones(
  counts: Record<InternshipStage, number>,
  currentStreak: number,
): Milestone[] {
  return [
    { key: "first-application", label: "First application", reached: counts.applied >= 1 },
    { key: "ten-applications", label: "10 applications", reached: counts.applied >= 10 },
    { key: "twenty-five", label: "25 applications", reached: counts.applied >= 25 },
    { key: "first-assessment", label: "First online assessment", reached: counts.assessment >= 1 },
    { key: "first-interview", label: "First interview", reached: counts.interview >= 1 },
    { key: "first-offer", label: "First offer", reached: counts.offer >= 1 },
    { key: "four-week-streak", label: "4-week streak", reached: currentStreak >= 4 },
  ];
}

/** Standard competition ranking: ties share a rank (1, 2, 2, 4). `points` is highest first. */
export function rankOf(points: number[], mine: number): number {
  return points.filter((p) => p > mine).length + 1;
}
