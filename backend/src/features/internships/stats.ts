// The numbers: jobs applied, this week's applications, the weekly streak and milestones. Pure functions of
// the saved dates, so the board is always computed fresh from the saved rows and can never
// disagree with them.
import {
  INTERNSHIP_STAGES,
  MIN_RING_APPLICATIONS,
  RINGS_START,
} from "@ttapp/shared";
import type {
  BoardBadge,
  InternshipStage,
  Milestone,
  RingPlace,
} from "@ttapp/shared";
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

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The date an application reached a stage, or null if it has not. */
export function stageDate(app: Application, stage: InternshipStage) {
  return app[stage];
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
export function streak(
  apps: Application[],
  goal: number,
  today: string,
): number {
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

export function countsByStage(
  apps: Application[],
): Record<InternshipStage, number> {
  const counts = { applied: 0, assessment: 0, interview: 0, offer: 0 };
  for (const app of apps) {
    for (const stage of INTERNSHIP_STAGES)
      if (app[stage] !== null) counts[stage]++;
  }
  return counts;
}

export function milestones(
  counts: Record<InternshipStage, number>,
  currentStreak: number,
): Milestone[] {
  return [
    {
      key: "first-application",
      label: "First application",
      reached: counts.applied >= 1,
    },
    {
      key: "ten-applications",
      label: "10 applications",
      reached: counts.applied >= 10,
    },
    {
      key: "twenty-five",
      label: "25 applications",
      reached: counts.applied >= 25,
    },
    {
      key: "first-assessment",
      label: "First online assessment",
      reached: counts.assessment >= 1,
    },
    {
      key: "first-interview",
      label: "First interview",
      reached: counts.interview >= 1,
    },
    { key: "first-offer", label: "First offer", reached: counts.offer >= 1 },
    {
      key: "four-week-streak",
      label: "4-week streak",
      reached: currentStreak >= 4,
    },
  ];
}

const PLACES: RingPlace[] = ["gold", "silver", "bronze"];

/**
 * Who wears a ring for one week. `counts` is each member's applications that week. Only people
 * with at least MIN_RING_APPLICATIONS qualify; places follow the usual ranking (ties share a
 * ring: two on 7 are both gold, the next is bronze). Nobody with fewer gets one, even first.
 */
export function ringsForWeek(
  counts: Map<string, number>,
): Map<string, RingPlace> {
  const qualified = [...counts.entries()].filter(
    ([, n]) => n >= MIN_RING_APPLICATIONS,
  );
  const rings = new Map<string, RingPlace>();
  for (const [memberId, n] of qualified) {
    const place = qualified.filter(([, other]) => other > n).length;
    if (place < PLACES.length) rings.set(memberId, PLACES[place]);
  }
  return rings;
}

/** Each member's applications in the week that starts on `monday`. */
function weekCounts(
  byMember: Map<string, Application[]>,
  monday: string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [memberId, apps] of byMember)
    counts.set(memberId, weekApplications(apps, monday));
  return counts;
}

/** This week's rings. */
export function currentRings(
  byMember: Map<string, Application[]>,
  today: string,
) {
  return ringsForWeek(weekCounts(byMember, weekStart(today)));
}

/**
 * How many past weeks each member finished in each place, from RINGS_START up to last week.
 * Worked out from the saved dates, so nothing extra is stored.
 */
export function ringHistory(
  byMember: Map<string, Application[]>,
  today: string,
): Map<string, Record<RingPlace, number>> {
  const history = new Map<string, Record<RingPlace, number>>();
  const thisWeek = weekStart(today);
  for (let week = RINGS_START; week < thisWeek; week = addDays(week, 7)) {
    for (const [memberId, place] of ringsForWeek(weekCounts(byMember, week))) {
      const tally = history.get(memberId) ?? { gold: 0, silver: 0, bronze: 0 };
      tally[place]++;
      history.set(memberId, tally);
    }
  }
  return history;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The public badges a member has earned, rarest first. These come from application counts,
 * streaks and ring weeks only: finding a stage (assessment, interview, offer) stays private
 * unless the member shares it as a win.
 */
export function publicBadges(
  applied: number,
  currentStreak: number,
  rings: Record<RingPlace, number>,
): BoardBadge[] {
  const all: Array<BoardBadge & { earned: boolean }> = [
    {
      key: "gold-weeks",
      label: plural(rings.gold, "gold week"),
      earned: rings.gold > 0,
    },
    {
      key: "eight-week-streak",
      label: "8-week streak",
      earned: currentStreak >= 8,
    },
    {
      key: "fifty-applications",
      label: "50 applications",
      earned: applied >= 50,
    },
    {
      key: "silver-weeks",
      label: plural(rings.silver, "silver week"),
      earned: rings.silver > 0,
    },
    {
      key: "four-week-streak",
      label: "4-week streak",
      earned: currentStreak >= 4,
    },
    {
      key: "bronze-weeks",
      label: plural(rings.bronze, "bronze week"),
      earned: rings.bronze > 0,
    },
    { key: "twenty-five", label: "25 applications", earned: applied >= 25 },
    {
      key: "ten-applications",
      label: "10 applications",
      earned: applied >= 10,
    },
    {
      key: "first-application",
      label: "First application",
      earned: applied >= 1,
    },
  ];
  return all.filter((b) => b.earned).map(({ key, label }) => ({ key, label }));
}

/** Standard competition ranking: ties share a rank (1, 2, 2, 4). */
export function rankOf(values: number[], mine: number): number {
  return values.filter((v) => v > mine).length + 1;
}
