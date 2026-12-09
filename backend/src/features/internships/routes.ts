import {
  COMPANY_HEADER,
  DEFAULT_WEEKLY_GOAL,
  MAX_WEEKLY_GOAL,
  RINGS_START,
  SHEET_HEADERS,
  WIN_STAGES,
} from "@ttapp/shared";
import type {
  BoardEntry,
  BoardResponse,
  FeedResponse,
  InternshipStage,
  MyInternships,
  WinStage,
} from "@ttapp/shared";
import { and, desc, eq, gt, inArray, isNull, max } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { db } from "../../common/db/client.ts";
import {
  internshipActivity,
  internshipApplications,
  internshipRingAnnouncements,
  internshipWins,
  internshipTrackers,
  members,
} from "../../common/db/schema.ts";
import { requirePermission } from "../../common/permissions.ts";
import { notPotentialNewMember } from "../../common/pnm.ts";
import { pushOfferShout, pushToMember } from "../../common/push.ts";
import { validateBody } from "../../common/validate.ts";
import {
  GoogleError,
  driveConfigured,
  serviceAccountEmail,
} from "../dashboard/google.ts";
import { parseSheetLink, sheetUrl } from "../dashboard/sheets.ts";
import { readInternshipSheet } from "./sheet.ts";
import { makeTrackerSheet, templateId, trashOwnedSheet } from "./template.ts";
import type { Application, SheetRead } from "./sheet.ts";
import {
  addDays,
  countsByStage,
  currentRings,
  milestones,
  pacificToday,
  publicBadges,
  rankOf,
  ringHistory,
  ringsForWeek,
  streak,
  weekApplications,
  weekStart,
} from "./stats.ts";

export const internshipsRouter = Router();

// A member's own sheet is re-read when they open the app, but not more often than this, so
// opening and closing the app does not make a request to Google every time.
const FRESH_MS = 2 * 60_000;
// After any read (good or bad), the same member may not trigger another within this.
const MIN_GAP_MS = 20_000;
const WIN_DAYS = 7;

const lastAttempt = new Map<string, number>();
// Making a sheet has its own timer: opening the page or disconnecting must not block it.
const lastCreate = new Map<string, number>();
const inFlight = new Map<string, Promise<void>>();

type Tracker = typeof internshipTrackers.$inferSelect;

function toApplication(
  row: typeof internshipApplications.$inferSelect,
): Application {
  return {
    applied: row.appliedOn,
    assessment: row.assessmentOn,
    interview: row.interviewOn,
    offer: row.offerOn,
  };
}

async function loadApplications(memberIds: string[]) {
  if (memberIds.length === 0) return new Map<string, Application[]>();
  const rows = await db
    .select()
    .from(internshipApplications)
    .where(inArray(internshipApplications.memberId, memberIds));
  const byMember = new Map<string, Application[]>();
  for (const row of rows) {
    const list = byMember.get(row.memberId) ?? [];
    list.push(toApplication(row));
    byMember.set(row.memberId, list);
  }
  return byMember;
}

/**
 * Saves a fresh read: replaces the member's rows as a whole, or not at all. With `recordActivity`,
 * a read that finds more recent applications (today or yesterday, so backfilling old rows is not
 * news) than were saved also leaves one feed row saying how many. Connecting a sheet passes false,
 * so what a sheet already holds never counts as new.
 */
async function saveRead(
  memberId: string,
  read: SheetRead,
  recordActivity = false,
) {
  const recentSince = addDays(pacificToday(), -1);
  await db.transaction(async (tx) => {
    const before = recordActivity
      ? (
          await tx
            .select({ appliedOn: internshipApplications.appliedOn })
            .from(internshipApplications)
            .where(eq(internshipApplications.memberId, memberId))
        ).filter((row) => row.appliedOn >= recentSince).length
      : 0;
    const after = read.applications.filter(
      (a) => a.applied >= recentSince,
    ).length;
    if (recordActivity && after > before) {
      await tx
        .insert(internshipActivity)
        .values({ memberId, count: after - before });
    }
    await tx
      .delete(internshipApplications)
      .where(eq(internshipApplications.memberId, memberId));
    if (read.applications.length > 0) {
      await tx.insert(internshipApplications).values(
        read.applications.map((a) => ({
          memberId,
          appliedOn: a.applied,
          assessmentOn: a.assessment,
          interviewOn: a.interview,
          offerOn: a.offer,
        })),
      );
    }
    await tx
      .update(internshipTrackers)
      .set({ lastSyncedAt: new Date(), lastError: null, skipped: read.skipped })
      .where(eq(internshipTrackers.memberId, memberId));
  });
}

/**
 * Re-reads the member's sheet and saves the result. A failed read keeps the last good rows and
 * records why. Several callers at once share one read.
 */
function sync(tracker: Tracker): Promise<void> {
  const running = inFlight.get(tracker.memberId);
  if (running) return running;
  lastAttempt.set(tracker.memberId, Date.now());
  const job = (async () => {
    try {
      const read = await readInternshipSheet(
        tracker.sheetId,
        tracker.sheetGid,
        pacificToday(),
      );
      await saveRead(tracker.memberId, read, true);
    } catch (error) {
      const message =
        error instanceof GoogleError
          ? error.message
          : "Couldn't read your sheet";
      if (!(error instanceof GoogleError))
        console.error("Internships sync:", error);
      await db
        .update(internshipTrackers)
        .set({ lastError: message })
        .where(eq(internshipTrackers.memberId, tracker.memberId));
    }
  })().finally(() => inFlight.delete(tracker.memberId));
  inFlight.set(tracker.memberId, job);
  return job;
}

async function getTracker(memberId: string): Promise<Tracker | null> {
  const [row] = await db
    .select()
    .from(internshipTrackers)
    .where(eq(internshipTrackers.memberId, memberId));
  return row ?? null;
}

/** For each stage, the highest count the member already answered "share it?" for. */
async function handledCounts(memberId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({
      stage: internshipWins.stage,
      top: max(internshipWins.stageCount),
    })
    .from(internshipWins)
    .where(eq(internshipWins.memberId, memberId))
    .groupBy(internshipWins.stage);
  return new Map(rows.map((r) => [r.stage, r.top ?? 0]));
}

/** Stages whose count has grown past what the member already answered for. */
function pendingFrom(
  counts: Record<InternshipStage, number>,
  handled: Map<string, number>,
): WinStage[] {
  return WIN_STAGES.filter(
    (stage) => counts[stage] > (handled.get(stage) ?? 0),
  );
}

/**
 * Old dates are not news: when a sheet is connected, every stage it already shows is saved as
 * "not shared", so only stages reached after this point are offered.
 */
async function saveBaseline(memberId: string) {
  const apps = (await loadApplications([memberId])).get(memberId) ?? [];
  const counts = countsByStage(apps);
  const handled = await handledCounts(memberId);
  const rows = pendingFrom(counts, handled).map((stage) => ({
    memberId,
    stage,
    stageCount: counts[stage],
    shared: false,
  }));
  if (rows.length > 0) await db.insert(internshipWins).values(rows);
}

/** Everyone on the board: active brothers with a tracker. Public columns only, by name. */
async function boardPeople() {
  return db
    .select({
      memberId: members.id,
      name: members.name,
      email: members.email,
      pictureUrl: members.pictureUrl,
      weeklyGoal: internshipTrackers.weeklyGoal,
    })
    .from(internshipTrackers)
    .innerJoin(members, eq(members.id, internshipTrackers.memberId))
    .where(and(isNull(members.removedAt), notPotentialNewMember));
}

function displayName(name: string | null, email: string): string {
  return name ?? email.split("@")[0];
}

async function buildMe(memberId: string): Promise<MyInternships> {
  const tracker = await getTracker(memberId);
  const today = pacificToday();
  const monday = weekStart(today);
  const people = await boardPeople();
  const byMember = await loadApplications(people.map((p) => p.memberId));
  const everyone = people.map((p) => (byMember.get(p.memberId) ?? []).length);

  const apps = byMember.get(memberId) ?? [];
  const counts = countsByStage(apps);
  const goal = tracker?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
  const currentStreak = streak(apps, goal, today);
  const applied = apps.length;
  const pendingWins = tracker
    ? pendingFrom(counts, await handledCounts(memberId))
    : [];

  return {
    connected: tracker !== null,
    serviceAccountEmail: serviceAccountEmail(),
    templateUrl: process.env.INTERNSHIP_TEMPLATE_URL?.startsWith("https://")
      ? process.env.INTERNSHIP_TEMPLATE_URL
      : null,
    canCreate:
      templateId() !== null &&
      driveConfigured() &&
      serviceAccountEmail() !== null,
    ownedByApp: tracker?.ownedByApp ?? false,
    sheetUrl: tracker ? sheetUrl(tracker.sheetId, tracker.sheetGid) : null,
    headers: [COMPANY_HEADER, ...Object.values(SHEET_HEADERS)],
    goal,
    showInFeed: tracker?.showInFeed ?? true,
    lastSyncedAt: tracker?.lastSyncedAt?.toISOString() ?? null,
    syncError: tracker?.lastError ?? null,
    skipped: tracker?.skipped ?? [],
    counts: counts as Record<InternshipStage, number>,
    applied,
    weekApplications: weekApplications(apps, monday),
    streak: currentStreak,
    rank: tracker ? rankOf(everyone, applied) : null,
    members: people.length,
    milestones: milestones(counts, currentStreak),
    pendingWins,
  };
}

// GET /api/internships/me: your own tracker. Opening the app is what re-reads your sheet: if
// the saved copy is more than a couple of minutes old, it is refreshed first.
internshipsRouter.get(
  "/me",
  requireLogin,
  requirePermission("internships.view"),
  async (req, res) => {
    const { member } = req.auth!;
    const tracker = await getTracker(member.id);
    // The Applications page asks for a fresh read every time it opens (?fresh=1); Home keeps the
    // gentler rule of re-reading only when the saved copy is a couple of minutes old.
    const always = req.query.fresh === "1";
    if (
      tracker &&
      (always ||
        tracker.lastSyncedAt === null ||
        Date.now() - tracker.lastSyncedAt.getTime() > FRESH_MS) &&
      Date.now() - (lastAttempt.get(member.id) ?? 0) > MIN_GAP_MS
    ) {
      await sync(tracker);
    }
    res.json(await buildMe(member.id));
  },
);

// POST /api/internships/me/refresh: the Refresh button. Same as opening, but even if the saved
// copy is fresh (still no more than one read every 20 seconds).
internshipsRouter.post(
  "/me/refresh",
  requireLogin,
  requirePermission("internships.manageOwn"),
  async (req, res) => {
    const { member } = req.auth!;
    const tracker = await getTracker(member.id);
    if (
      tracker &&
      Date.now() - (lastAttempt.get(member.id) ?? 0) > MIN_GAP_MS
    ) {
      await sync(tracker);
    }
    res.json(await buildMe(member.id));
  },
);

const sheetBody = z.object({ link: z.string().min(1).max(500) });

// PUT /api/internships/me/sheet: connect (or change) your sheet. It is read first, and only
// saved if the read works, so a wrong link never replaces a good one.
internshipsRouter.put(
  "/me/sheet",
  requireLogin,
  requirePermission("internships.manageOwn"),
  validateBody(sheetBody),
  async (req, res) => {
    const { member } = req.auth!;
    const parsed = parseSheetLink((req.body as z.infer<typeof sheetBody>).link);
    if ("error" in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    if (Date.now() - (lastAttempt.get(member.id) ?? 0) < MIN_GAP_MS) {
      res.status(429).json({ error: "Wait a few seconds and try again" });
      return;
    }
    lastAttempt.set(member.id, Date.now());
    let read: SheetRead;
    try {
      read = await readInternshipSheet(parsed.id, parsed.gid, pacificToday());
    } catch (error) {
      if (!(error instanceof GoogleError)) throw error;
      const account = serviceAccountEmail();
      res.status(400).json({
        error:
          error.reason === "no_access"
            ? `You haven't shared the sheet yet. Share it with ${account ?? "the app's address"} as a Viewer, then connect again`
            : error.message,
      });
      return;
    }
    await db
      .insert(internshipTrackers)
      .values({ memberId: member.id, sheetId: parsed.id, sheetGid: parsed.gid })
      .onConflictDoUpdate({
        target: internshipTrackers.memberId,
        set: { sheetId: parsed.id, sheetGid: parsed.gid },
      });
    await saveRead(member.id, read);
    await saveBaseline(member.id);
    res.json(await buildMe(member.id));
  },
);

// POST /api/internships/me/create-sheet: "Make my tracker". The app's robot account copies the
// template, shares the copy with your email as an editor, and connects it. Once per member: if
// you already have a tracker, use Change sheet instead.
internshipsRouter.post(
  "/me/create-sheet",
  requireLogin,
  requirePermission("internships.manageOwn"),
  async (req, res) => {
    const { member } = req.auth!;
    if (await getTracker(member.id)) {
      res.status(409).json({ error: "You already have a tracker" });
      return;
    }
    if (Date.now() - (lastCreate.get(member.id) ?? 0) < MIN_GAP_MS) {
      res.status(429).json({ error: "Wait a few seconds and try again" });
      return;
    }
    lastCreate.set(member.id, Date.now());
    let made: { sheetId: string; gid: number };
    try {
      made = await makeTrackerSheet(member.email, member.name);
    } catch (error) {
      if (!(error instanceof GoogleError)) throw error;
      console.error("Internships create-sheet:", error.reason);
      res.status(502).json({
        error:
          'Couldn\'t make your sheet right now. Try again in a minute, or use "I already have a sheet"',
      });
      return;
    }
    await db
      .insert(internshipTrackers)
      .values({
        memberId: member.id,
        sheetId: made.sheetId,
        sheetGid: made.gid,
        ownedByApp: true,
      })
      .onConflictDoNothing({ target: internshipTrackers.memberId });
    // The new sheet is empty; reading it just stamps the time and clears any old copy.
    await saveRead(member.id, { applications: [], skipped: [] });
    res.json(await buildMe(member.id));
  },
);

// DELETE /api/internships/me/sheet: "Delete sheet". Your saved dates are deleted and you leave the
// board. A sheet the app made for you is moved to the trash too (a sheet you connected yourself is
// only disconnected: it stays in your Drive).
internshipsRouter.delete(
  "/me/sheet",
  requireLogin,
  requirePermission("internships.manageOwn"),
  async (req, res) => {
    const { member } = req.auth!;
    const tracker = await getTracker(member.id);
    await db.transaction(async (tx) => {
      await tx
        .delete(internshipActivity)
        .where(eq(internshipActivity.memberId, member.id));
      await tx
        .delete(internshipApplications)
        .where(eq(internshipApplications.memberId, member.id));
      await tx
        .delete(internshipTrackers)
        .where(eq(internshipTrackers.memberId, member.id));
    });
    if (tracker?.ownedByApp) await trashOwnedSheet(tracker.sheetId);
    res.json(await buildMe(member.id));
  },
);

const goalBody = z.object({
  goal: z.number().int().min(1).max(MAX_WEEKLY_GOAL),
});

// PUT /api/internships/me/goal: how many applications a week count as a good week.
internshipsRouter.put(
  "/me/goal",
  requireLogin,
  requirePermission("internships.manageOwn"),
  validateBody(goalBody),
  async (req, res) => {
    const { member } = req.auth!;
    const { goal } = req.body as z.infer<typeof goalBody>;
    const updated = await db
      .update(internshipTrackers)
      .set({ weeklyGoal: goal })
      .where(eq(internshipTrackers.memberId, member.id))
      .returning({ id: internshipTrackers.id });
    if (updated.length === 0) {
      res.status(409).json({ error: "Connect your sheet first" });
      return;
    }
    res.json(await buildMe(member.id));
  },
);

const feedBody = z.object({ show: z.boolean() });

// PUT /api/internships/me/feed: show or hide your new applications in the feed row.
internshipsRouter.put(
  "/me/feed",
  requireLogin,
  requirePermission("internships.manageOwn"),
  validateBody(feedBody),
  async (req, res) => {
    const { member } = req.auth!;
    const { show } = req.body as z.infer<typeof feedBody>;
    const updated = await db
      .update(internshipTrackers)
      .set({ showInFeed: show })
      .where(eq(internshipTrackers.memberId, member.id))
      .returning({ id: internshipTrackers.id });
    if (updated.length === 0) {
      res.status(409).json({ error: "Connect your sheet first" });
      return;
    }
    res.json(await buildMe(member.id));
  },
);

// GET /api/internships/activity: the newest feed activity from today (Pacific), for the one-row
// feed. Members who turned it off, left, or are Potential New Members never appear. Names only,
// never a company or role.
internshipsRouter.get(
  "/activity",
  requireLogin,
  requirePermission("internships.view"),
  async (req, res) => {
    const { member } = req.auth!;
    const today = pacificToday();
    const since = new Date(Date.now() - 48 * 3_600_000);
    const rows = await db
      .select({
        memberId: internshipActivity.memberId,
        count: internshipActivity.count,
        at: internshipActivity.createdAt,
        name: members.name,
        email: members.email,
      })
      .from(internshipActivity)
      .innerJoin(
        internshipTrackers,
        eq(internshipTrackers.memberId, internshipActivity.memberId),
      )
      .innerJoin(members, eq(members.id, internshipActivity.memberId))
      .where(
        and(
          gt(internshipActivity.createdAt, since),
          eq(internshipTrackers.showInFeed, true),
          isNull(members.removedAt),
          notPotentialNewMember,
        ),
      )
      .orderBy(desc(internshipActivity.createdAt))
      .limit(20);
    const latest = rows.find((row) => pacificToday(row.at) === today);
    const body: FeedResponse = {
      activity: latest
        ? {
            name:
              latest.memberId === member.id
                ? "You"
                : displayName(latest.name, latest.email),
            count: latest.count,
            ageSeconds: Math.max(
              0,
              Math.round((Date.now() - latest.at.getTime()) / 1000),
            ),
          }
        : null,
    };
    res.json(body);
  },
);

const winBody = z.object({
  stage: z.enum(WIN_STAGES),
  share: z.boolean(),
});

// POST /api/internships/me/wins: answer "share it with the chapter?" for a new stage. Either
// answer is saved so you are not asked again. A shared win goes in the Wins feed (name and
// stage, never the company); a shared offer also sends a push.
internshipsRouter.post(
  "/me/wins",
  requireLogin,
  requirePermission("internships.manageOwn"),
  validateBody(winBody),
  async (req, res) => {
    const { member } = req.auth!;
    const { stage, share } = req.body as z.infer<typeof winBody>;
    const me = await buildMe(member.id);
    if (!me.pendingWins.includes(stage)) {
      res.status(409).json({ error: "There's nothing new to share for that" });
      return;
    }
    const [win] = await db
      .insert(internshipWins)
      .values({
        memberId: member.id,
        stage,
        stageCount: me.counts[stage],
        shared: share,
      })
      .returning({ id: internshipWins.id });
    if (share && stage === "offer") {
      void pushOfferShout(win.id, member.id, member.name); // never throws
    }
    res.json(await buildMe(member.id));
  },
);

const PLACE_TEXT = {
  gold: "gold",
  silver: "silver",
  bronze: "bronze",
} as const;
let announcedWeek = ""; // the last week this server already checked, so most requests skip the query

/**
 * On the first board request after a week ends, tell last week's top three, once. The week's row
 * is inserted first and only the request that inserted it sends, so two requests or two servers
 * cannot both announce it. Weeks before RINGS_START are never announced.
 */
async function announceRings(
  people: Array<{ memberId: string }>,
  byMember: Map<string, Application[]>,
  today: string,
): Promise<void> {
  const lastWeek = addDays(weekStart(today), -7);
  if (lastWeek < RINGS_START || announcedWeek === lastWeek) return;
  try {
    const inserted = await db
      .insert(internshipRingAnnouncements)
      .values({ weekStart: lastWeek })
      .onConflictDoNothing()
      .returning({ weekStart: internshipRingAnnouncements.weekStart });
    announcedWeek = lastWeek;
    if (inserted.length === 0) return;
    const counts = new Map(
      people.map((p) => [
        p.memberId,
        weekApplications(byMember.get(p.memberId) ?? [], lastWeek),
      ]),
    );
    for (const [memberId, place] of ringsForWeek(counts)) {
      const n = counts.get(memberId) ?? 0;
      await pushToMember(memberId, {
        title: `You took ${PLACE_TEXT[place]} last week`,
        body: `${n} ${n === 1 ? "application" : "applications"}. Nice work.`,
        url: "/leaderboard",
        tag: `ring-${lastWeek}`,
      });
    }
  } catch (error) {
    console.error("Internships: could not announce the ring winners", error);
  }
}

// GET /api/internships/board: names and how many jobs each person applied to, nothing else.
// Company, role and the stages are never read here, only the saved Applied dates, and only
// counted. Shared wins (name and stage) come with it.
internshipsRouter.get(
  "/board",
  requireLogin,
  requirePermission("internships.view"),
  async (req, res) => {
    const { member } = req.auth!;
    const today = pacificToday();
    const monday = weekStart(today);
    const people = await boardPeople();
    const byMember = await loadApplications(people.map((p) => p.memberId));
    const rings = currentRings(byMember, today);
    const history = ringHistory(byMember, today);
    const entries: BoardEntry[] = people.map((p) => {
      const apps = byMember.get(p.memberId) ?? [];
      const past = history.get(p.memberId) ?? { gold: 0, silver: 0, bronze: 0 };
      return {
        memberId: p.memberId,
        name: displayName(p.name, p.email),
        pictureUrl: p.pictureUrl,
        applied: apps.length,
        weekApplied: weekApplications(apps, monday),
        ring: rings.get(p.memberId) ?? null,
        ringWeeks: past,
        badges: publicBadges(
          apps.length,
          streak(apps, p.weeklyGoal, today),
          past,
        ),
      };
    });
    void announceRings(people, byMember, today);

    const since = new Date(Date.now() - WIN_DAYS * 86_400_000);
    const winRows = await db
      .select({
        id: internshipWins.id,
        memberId: members.id,
        name: members.name,
        email: members.email,
        stage: internshipWins.stage,
        at: internshipWins.createdAt,
      })
      .from(internshipWins)
      .innerJoin(members, eq(members.id, internshipWins.memberId))
      .where(
        and(
          eq(internshipWins.shared, true),
          gt(internshipWins.createdAt, since),
          isNull(members.removedAt),
          notPotentialNewMember,
        ),
      )
      .orderBy(desc(internshipWins.createdAt))
      .limit(30);

    const body: BoardResponse = {
      entries,
      wins: winRows.map((w) => ({
        id: w.id,
        memberId: w.memberId,
        name: displayName(w.name, w.email),
        stage: w.stage as WinStage,
        at: w.at.toISOString(),
      })),
      myId: member.id,
    };
    res.json(body);
  },
);
