import { DEFAULT_WEEKLY_GOAL, MAX_WEEKLY_GOAL, SHEET_HEADERS } from "@ttapp/shared";
import type {
  BoardEntry,
  BoardResponse,
  InternshipStage,
  MyInternships,
} from "@ttapp/shared";
import { and, desc, eq, gt, inArray, isNull, max } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { db } from "../../common/db/client.ts";
import {
  internshipApplications,
  internshipOfferShouts,
  internshipTrackers,
  members,
} from "../../common/db/schema.ts";
import { requirePermission } from "../../common/permissions.ts";
import { notPotentialNewMember } from "../../common/pnm.ts";
import { pushOfferShout } from "../../common/push.ts";
import { validateBody } from "../../common/validate.ts";
import { GoogleError, serviceAccountEmail } from "../dashboard/google.ts";
import { parseSheetLink, sheetUrl } from "../dashboard/sheets.ts";
import { readInternshipSheet } from "./sheet.ts";
import type { Application, SheetRead } from "./sheet.ts";
import {
  countsByStage,
  milestones,
  pacificToday,
  rankOf,
  streak,
  totalPoints,
  weekApplications,
  weekPoints,
  weekStart,
} from "./stats.ts";

export const internshipsRouter = Router();

// A member's own sheet is re-read when they open the app, but not more often than this, so
// opening and closing the app does not make a request to Google every time.
const FRESH_MS = 2 * 60_000;
// After any read (good or bad), the same member may not trigger another within this.
const MIN_GAP_MS = 20_000;
const SHOUT_DAYS = 7;

const lastAttempt = new Map<string, number>();
const inFlight = new Map<string, Promise<void>>();

type Tracker = typeof internshipTrackers.$inferSelect;

function toApplication(row: typeof internshipApplications.$inferSelect): Application {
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

/** Saves a fresh read: replaces the member's rows as a whole, or not at all. */
async function saveRead(memberId: string, read: SheetRead) {
  await db.transaction(async (tx) => {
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
      await saveRead(tracker.memberId, read);
    } catch (error) {
      const message =
        error instanceof GoogleError ? error.message : "Couldn't read your sheet";
      if (!(error instanceof GoogleError)) console.error("Internships sync:", error);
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

/** Everyone on the board: active brothers with a tracker. Public columns only, by name. */
async function boardPeople() {
  return db
    .select({
      memberId: members.id,
      name: members.name,
      email: members.email,
      pictureUrl: members.pictureUrl,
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
  const everyone = people.map((p) => totalPoints(byMember.get(p.memberId) ?? []));

  const apps = byMember.get(memberId) ?? [];
  const counts = countsByStage(apps);
  const goal = tracker?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
  const currentStreak = streak(apps, goal, today);
  const points = totalPoints(apps);

  let canAnnounceOffer = false;
  if (tracker && counts.offer > 0) {
    const [last] = await db
      .select({ top: max(internshipOfferShouts.offersCount) })
      .from(internshipOfferShouts)
      .where(eq(internshipOfferShouts.memberId, memberId));
    canAnnounceOffer = counts.offer > (last?.top ?? 0);
  }

  return {
    connected: tracker !== null,
    serviceAccountEmail: serviceAccountEmail(),
    templateUrl: process.env.INTERNSHIP_TEMPLATE_URL?.startsWith("https://")
      ? process.env.INTERNSHIP_TEMPLATE_URL
      : null,
    sheetUrl: tracker ? sheetUrl(tracker.sheetId, tracker.sheetGid) : null,
    headers: Object.values(SHEET_HEADERS),
    goal,
    lastSyncedAt: tracker?.lastSyncedAt?.toISOString() ?? null,
    syncError: tracker?.lastError ?? null,
    skipped: tracker?.skipped ?? [],
    counts: counts as Record<InternshipStage, number>,
    points,
    weekPoints: weekPoints(apps, monday),
    weekApplications: weekApplications(apps, monday),
    streak: currentStreak,
    rank: tracker ? rankOf(everyone, points) : null,
    members: people.length,
    milestones: milestones(counts, currentStreak),
    canAnnounceOffer,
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
    if (
      tracker &&
      (tracker.lastSyncedAt === null ||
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
    if (tracker && Date.now() - (lastAttempt.get(member.id) ?? 0) > MIN_GAP_MS) {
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
      res.status(400).json({ error: error.message });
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
    res.json(await buildMe(member.id));
  },
);

// DELETE /api/internships/me/sheet: disconnect. Your saved dates are deleted; you leave the board.
internshipsRouter.delete(
  "/me/sheet",
  requireLogin,
  requirePermission("internships.manageOwn"),
  async (req, res) => {
    const { member } = req.auth!;
    await db.transaction(async (tx) => {
      await tx
        .delete(internshipApplications)
        .where(eq(internshipApplications.memberId, member.id));
      await tx
        .delete(internshipTrackers)
        .where(eq(internshipTrackers.memberId, member.id));
    });
    res.json(await buildMe(member.id));
  },
);

const goalBody = z.object({ goal: z.number().int().min(1).max(MAX_WEEKLY_GOAL) });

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

// POST /api/internships/me/announce-offer: "Tell the chapter". Allowed once per new offer. The
// message names you and never the company.
internshipsRouter.post(
  "/me/announce-offer",
  requireLogin,
  requirePermission("internships.manageOwn"),
  async (req, res) => {
    const { member } = req.auth!;
    const me = await buildMe(member.id);
    if (!me.canAnnounceOffer) {
      res.status(409).json({ error: "There's no new offer to announce" });
      return;
    }
    const [shout] = await db
      .insert(internshipOfferShouts)
      .values({ memberId: member.id, offersCount: me.counts.offer })
      .returning({ id: internshipOfferShouts.id });
    void pushOfferShout(shout.id, member.id, member.name); // never throws
    res.json(await buildMe(member.id));
  },
);

// GET /api/internships/board: names and points, nothing else. Company, role and any detail
// about one application are never read here, only the saved dates, and only summed.
internshipsRouter.get(
  "/board",
  requireLogin,
  requirePermission("internships.view"),
  async (req, res) => {
    const { member } = req.auth!;
    const monday = weekStart(pacificToday());
    const people = await boardPeople();
    const byMember = await loadApplications(people.map((p) => p.memberId));
    const scored = people.map((p) => {
      const apps = byMember.get(p.memberId) ?? [];
      return {
        memberId: p.memberId,
        name: displayName(p.name, p.email),
        pictureUrl: p.pictureUrl,
        points: totalPoints(apps),
        weekPoints: weekPoints(apps, monday),
      };
    });
    const allPoints = scored.map((e) => e.points);
    const entries: BoardEntry[] = scored
      .map((e) => ({ ...e, rank: rankOf(allPoints, e.points) }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

    const since = new Date(Date.now() - SHOUT_DAYS * 86_400_000);
    const shoutRows = await db
      .select({
        memberId: members.id,
        name: members.name,
        email: members.email,
        at: internshipOfferShouts.createdAt,
      })
      .from(internshipOfferShouts)
      .innerJoin(members, eq(members.id, internshipOfferShouts.memberId))
      .where(
        and(
          gt(internshipOfferShouts.createdAt, since),
          isNull(members.removedAt),
          notPotentialNewMember,
        ),
      )
      .orderBy(desc(internshipOfferShouts.createdAt))
      .limit(10);

    const body: BoardResponse = {
      entries,
      shouts: shoutRows.map((s) => ({
        memberId: s.memberId,
        name: displayName(s.name, s.email),
        at: s.at.toISOString(),
      })),
      myId: member.id,
    };
    res.json(body);
  },
);
