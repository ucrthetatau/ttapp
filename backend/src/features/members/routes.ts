import type {
  AddMemberResponse,
  BulkAddMembersResponse,
  BulkAddResult,
  MemberSummary,
  MembersResponse,
  Role,
} from "@ttapp/shared";
import {
  TransactionRollbackError,
  and,
  count,
  eq,
  isNull,
  ne,
} from "drizzle-orm";
import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { db } from "../../common/db/client.ts";
import {
  ringMemberList,
  ringMembers,
  ringVotes,
} from "../../common/doorbell.ts";
import {
  memberRoles,
  members,
  featuredItems,
  posts,
  internshipApplications,
  internshipActivity,
  internshipWins,
  internshipTrackers,
  pushSubscriptions,
  roles,
  rsvps,
  sessions,
  voteResponses,
} from "../../common/db/schema.ts";
import { ERASED_DOMAIN, isErased } from "../../common/erased.ts";
import { can, requirePermission } from "../../common/permissions.ts";
import { deleteSessionsForMember } from "../../common/sessions.ts";
import { validateBody } from "../../common/validate.ts";
import { deleteOwnedSheet } from "../internships/template.ts";
import {
  MAX_EMAIL_LENGTH,
  addOrRestoreMember,
  emailField,
} from "./addMember.ts";

export const membersRouter = Router();

// GET /api/members: everyone ever added, active and removed, with their roles.
// Removed members are included (removedAt is set) so the page can show and restore them.
membersRouter.get(
  "/",
  requireLogin,
  requirePermission("members.manage"),
  async (_req, res) => {
    // Two small queries instead of one join, so a member with no roles still gets a row.
    const [memberRows, roleRows] = await Promise.all([
      db.select().from(members).orderBy(members.email),
      db
        .select({ memberId: memberRoles.memberId, name: roles.name })
        .from(memberRoles)
        .innerJoin(roles, eq(memberRoles.roleId, roles.id)),
    ]);

    // member_id -> the roles granted to that person (officer, president, admin).
    const grantedByMember = new Map<string, Role[]>();
    for (const row of roleRows) {
      if (row.name === "member") continue; // "member" is implicit, not stored per person
      const granted = grantedByMember.get(row.memberId) ?? [];
      granted.push(row.name as Role);
      grantedByMember.set(row.memberId, granted);
    }

    const body: MembersResponse = {
      members: memberRows.map((member): MemberSummary => {
        const granted = grantedByMember.get(member.id) ?? [];
        return {
          id: member.id,
          email: member.email,
          name: member.name,
          roles: member.removedAt
            ? granted
            : granted.includes("pnm")
              ? ["pnm"] // not a brother yet: never "member"
              : ["member", ...granted],
          removedAt: member.removedAt?.toISOString() ?? null,
          canVote: member.canVote,
          erased: isErased(member.email),
        };
      }),
    };
    res.json(body);
  },
);

const addMemberBody = z.object({
  email: emailField,
  // Add them as a Potential New Member (not yet initiated) instead of a brother.
  potentialNewMember: z.boolean().optional(),
});

// POST /api/members: adds an email to the allowlist so that person can sign in.
// Adding someone who was removed brings them back (that is how restore works). The adding
// itself is in addMember.ts, shared with the bulk route below.
membersRouter.post(
  "/",
  requireLogin,
  requirePermission("members.manage"),
  validateBody(addMemberBody),
  async (req, res) => {
    const { email, potentialNewMember } = req.body as z.infer<
      typeof addMemberBody
    >;
    const outcome = await addOrRestoreMember(db, email, potentialNewMember);

    if (outcome.status === "already_member") {
      res.status(409).json({ error: "That person is already a member" });
      return;
    }
    const body: AddMemberResponse = {
      id: outcome.id,
      email: outcome.email,
      restored: outcome.status === "restored",
    };
    res.status(outcome.status === "restored" ? 200 : 201).json(body);
    void ringMemberList("list-changed");
  },
);

// One request can carry this many emails. A chapter is a few dozen people, so 100 is plenty,
// and the cap keeps one request (and the one transaction it runs in) small. Past it the
// officer pastes the rest in a second go.
const MAX_BULK = 100;

// The list itself is checked here (not empty, not too long). Each email is NOT checked here:
// one bad address must not reject the whole list, so each gets its own result below.
const bulkBody = z.object({
  emails: z
    .array(z.string())
    .min(1, "Add at least one email")
    .max(MAX_BULK, `Add at most ${MAX_BULK} emails at a time`),
  potentialNewMember: z.boolean().optional(),
});

// POST /api/members/bulk: adds a pasted list. Every email gets its own result, in the order
// sent, and one bad email never stops the rest (so the good ones are added and the bad ones
// reported). A repeat of an earlier email in the same list is reported as "duplicate": the
// first one counts. It is one request, not the page calling the single add in a loop, so the
// whole list lands in a single transaction: if the database fails partway the answer is an
// error and nothing was added, never "some of them, we're not sure which".
membersRouter.post(
  "/bulk",
  requireLogin,
  requirePermission("members.manage"),
  validateBody(bulkBody),
  async (req, res) => {
    const { emails, potentialNewMember } = req.body as z.infer<typeof bulkBody>;

    const results = await db.transaction(async (tx) => {
      const seen = new Set<string>();
      const out: BulkAddResult[] = [];
      for (const raw of emails) {
        const parsed = emailField.safeParse(raw);
        // An address longer than any real one is refused here, so the database never sees it.
        if (!parsed.success || parsed.data.length > MAX_EMAIL_LENGTH) {
          // Echo what was pasted, but not an unbounded amount of it.
          out.push({ email: raw.trim().slice(0, 100), status: "invalid" });
          continue;
        }
        const email = parsed.data;
        if (seen.has(email)) {
          out.push({ email, status: "duplicate" });
          continue;
        }
        seen.add(email);
        const outcome = await addOrRestoreMember(tx, email, potentialNewMember);
        out.push({ email, status: outcome.status });
      }
      return out;
    });

    const body: BulkAddMembersResponse = { results };
    res.json(body);
    if (results.some((r) => r.status === "added" || r.status === "restored")) {
      void ringMemberList("list-changed");
    }
  },
);

// What a change needs from the database: db itself, or the transaction handed to a callback.
type Writer = Pick<typeof db, "update" | "delete">;

// Runs a change that may take an admin away, and undoes it if no active admin would be left.
// Returns false when it was undone. Locking the admin role row makes two such changes take
// turns, so each one counts the admins correctly (two admins can't both step aside).
async function changeKeepingAnAdmin(
  change: (writer: Writer) => PromiseLike<unknown>,
): Promise<boolean> {
  const adminRoleId = await findRoleId("admin");
  try {
    await db.transaction(async (tx) => {
      await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.id, adminRoleId))
        .for("update");
      await change(tx);
      const [{ admins }] = await tx
        .select({ admins: count() })
        .from(memberRoles)
        .innerJoin(members, eq(memberRoles.memberId, members.id))
        .where(
          and(eq(memberRoles.roleId, adminRoleId), isNull(members.removedAt)),
        );
      if (admins === 0) tx.rollback(); // undoes the change above
    });
    return true;
  } catch (err) {
    if (err instanceof TransactionRollbackError) return false;
    throw err;
  }
}

async function findRoleId(name: string) {
  const [role] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.name, name));
  if (!role) throw new Error(`Role "${name}" is missing from the roles table`);
  return role.id;
}

// DELETE /api/members/:id: removes a member. Nothing is deleted: removed_at is set, so they
// can't sign in and their posts and history stay. Their roles are cleared, so someone who
// is restored later starts as a plain member. Safe to repeat: every step can run again.
membersRouter.delete(
  "/:id",
  requireLogin,
  requirePermission("members.manage"),
  async (req, res) => {
    const auth = req.auth;
    if (!auth) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }
    const targetId = z.uuid().safeParse(req.params.id);
    if (!targetId.success) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    if (targetId.data === auth.member.id) {
      res.status(400).json({ error: "You can't remove yourself" });
      return;
    }

    const [target] = await db
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, targetId.data));
    if (!target) {
      res.status(404).json({ error: "Member not found" });
      return;
    }

    // Officers can remove plain members. Anyone with a granted role needs an admin.
    const heldRoles = (
      await db
        .select({ name: roles.name })
        .from(memberRoles)
        .innerJoin(roles, eq(memberRoles.roleId, roles.id))
        .where(
          and(
            eq(memberRoles.memberId, target.id),
            ne(roles.name, "member"),
            // A Potential New Member is not an officer-level role: officers may remove them.
            ne(roles.name, "pnm"),
          ),
        )
    ).map((row) => row.name);
    if (heldRoles.length > 0 && !can(auth.roles, "roles.grant")) {
      res.status(403).json({
        error: "Only an admin can remove an officer, president or admin",
      });
      return;
    }

    // Removing first cuts them off at once: findSession ignores removed members.
    const removeFromList = async (writer: Writer) => {
      await writer
        .update(members)
        .set({ removedAt: new Date() })
        .where(and(eq(members.id, target.id), isNull(members.removedAt)));
      await writer
        .delete(memberRoles)
        .where(eq(memberRoles.memberId, target.id));
    };
    if (heldRoles.includes("admin")) {
      // Two admins removing each other at once must not leave the chapter with none.
      if (!(await changeKeepingAnAdmin(removeFromList))) {
        res.status(409).json({ error: "There must be at least one admin" });
        return;
      }
    } else {
      await removeFromList(db);
    }
    await deleteSessionsForMember(target.id);
    // No more notifications for someone who left. (The sender also skips removed members.)
    await db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.memberId, target.id));
    res.status(204).end();
    // Their open app signs them out at once; others' vote screens drop them. ring* never throw.
    ringRoles();
    void ringVotes("vote-changed");
  },
);

// A role or membership change: every open app re-reads who it is, and open Members pages
// reload their list. Neither call throws.
function ringRoles() {
  void ringMembers("member-changed");
  void ringMemberList("list-changed");
}

// "member" is implicit, so only these three can be granted or revoked.
const grantableRole = z.enum(["officer", "president", "admin"]);

// Reads :id and :role from the URL. On a bad value it sends the error itself and returns
// undefined, so the caller just stops.
function readRoleParams(req: Request, res: Response) {
  const memberId = z.uuid().safeParse(req.params.id);
  if (!memberId.success) {
    res.status(404).json({ error: "Member not found" });
    return undefined;
  }
  const role = grantableRole.safeParse(req.params.role);
  if (!role.success) {
    res.status(400).json({ error: "Role must be officer, president or admin" });
    return undefined;
  }
  return { memberId: memberId.data, role: role.data };
}

// PUT /api/members/:id/roles/:role: gives someone a role. Admin only (roles.grant).
// Granting a role they already hold is fine. Several people can be president at once: each can
// run votes and see the details, and none of them votes.
membersRouter.put(
  "/:id/roles/:role",
  requireLogin,
  requirePermission("roles.grant"),
  async (req, res) => {
    const params = readRoleParams(req, res);
    if (!params) return;

    const [member] = await db
      .select({ id: members.id, removedAt: members.removedAt })
      .from(members)
      .where(eq(members.id, params.memberId));
    if (!member) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    if (member.removedAt) {
      res
        .status(409)
        .json({ error: "That member was removed. Add them again first" });
      return;
    }

    // Initiate them first: a Potential New Member who also held a brother role would be a
    // brother with extra steps. (loadRoles ignores other roles for them too.)
    if (await isPotentialNewMember(member.id)) {
      res.status(409).json({
        error: "That person is a Potential New Member. Initiate them first",
      });
      return;
    }

    const roleId = await findRoleId(params.role);
    await db
      .insert(memberRoles)
      .values({ memberId: member.id, roleId })
      .onConflictDoNothing();
    res.status(204).end();
    ringRoles(); // never throws
  },
);

// DELETE /api/members/:id/roles/:role: takes a role away. Admin only (roles.grant).
// Revoking admin from the last admin is refused, so the chapter can't lock itself out.
membersRouter.delete(
  "/:id/roles/:role",
  requireLogin,
  requirePermission("roles.grant"),
  async (req, res) => {
    const params = readRoleParams(req, res);
    if (!params) return;

    const [member] = await db
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, params.memberId));
    if (!member) {
      res.status(404).json({ error: "Member not found" });
      return;
    }

    const roleId = await findRoleId(params.role);
    const holdsRole = and(
      eq(memberRoles.memberId, member.id),
      eq(memberRoles.roleId, roleId),
    );
    if (params.role !== "admin") {
      await db.delete(memberRoles).where(holdsRole);
      res.status(204).end();
      ringRoles();
      return;
    }

    const kept = await changeKeepingAnAdmin((writer) =>
      writer.delete(memberRoles).where(holdsRole),
    );
    if (!kept) {
      res.status(409).json({ error: "There must be at least one admin" });
      return;
    }
    res.status(204).end();
    ringRoles();
  },
);

async function isPotentialNewMember(memberId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: memberRoles.id })
    .from(memberRoles)
    .innerJoin(roles, eq(memberRoles.roleId, roles.id))
    .where(and(eq(memberRoles.memberId, memberId), eq(roles.name, "pnm")));
  return Boolean(row);
}

// POST /api/members/:id/initiate: a Potential New Member becomes a brother. Taking away the
// "pnm" role is all it takes: they keep their account, sign-in and history, and from their next
// request they hold "member" like every brother. Officers can do it (members.manage); safe to
// repeat on someone already a brother? No: that is a 409, so a stray tap on the wrong row is
// told it did nothing.
membersRouter.post(
  "/:id/initiate",
  requireLogin,
  requirePermission("members.manage"),
  async (req, res) => {
    const memberId = z.uuid().safeParse(req.params.id);
    if (!memberId.success) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    const [member] = await db
      .select({ id: members.id, removedAt: members.removedAt })
      .from(members)
      .where(eq(members.id, memberId.data));
    if (!member) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    if (member.removedAt) {
      res
        .status(409)
        .json({ error: "That member was removed. Add them again first" });
      return;
    }
    const pnmRoleId = await findRoleId("pnm");
    const removed = await db
      .delete(memberRoles)
      .where(
        and(
          eq(memberRoles.memberId, member.id),
          eq(memberRoles.roleId, pnmRoleId),
        ),
      )
      .returning({ id: memberRoles.id });
    if (removed.length === 0) {
      res.status(409).json({ error: "That person is already a brother" });
      return;
    }
    res.status(204).end();
    ringRoles(); // their open app re-reads who it is and drops the limited view
    void ringVotes("vote-changed"); // they now count among the people who can vote
  },
);

// Does anything they did still point at this member?
async function hasHistory(
  tx: Pick<typeof db, "select">,
  memberId: string,
): Promise<boolean> {
  const [post] = await tx
    .select({ id: posts.id })
    .from(posts)
    .where(eq(posts.authorId, memberId))
    .limit(1);
  const [rsvp] = await tx
    .select({ id: rsvps.id })
    .from(rsvps)
    .where(eq(rsvps.memberId, memberId))
    .limit(1);
  const [vote] = await tx
    .select({ id: voteResponses.id })
    .from(voteResponses)
    .where(eq(voteResponses.memberId, memberId))
    .limit(1);
  const [featured] = await tx
    .select({ id: featuredItems.id })
    .from(featuredItems)
    .where(eq(featuredItems.createdBy, memberId))
    .limit(1);
  return Boolean(post || rsvp || vote || featured);
}

// POST /api/members/:id/erase: clears a REMOVED member's personal data for good. Their
// sessions, push subscriptions and roles are deleted. With no history the row is deleted too; with
// history it stays as an anonymous "former member" so posts, RSVPs and vote totals still add
// up. Their old email is free afterwards. Safe to repeat.
membersRouter.post(
  "/:id/erase",
  requireLogin,
  requirePermission("members.manage"),
  async (req, res) => {
    const memberId = z.uuid().safeParse(req.params.id);
    if (!memberId.success) {
      res.status(404).json({ error: "Member not found" });
      return;
    }

    const ownedSheets: string[] = [];
    const outcome = await db.transaction(async (tx) => {
      // Locking the row stops a restore and an erase from both going through.
      const [target] = await tx
        .select({
          id: members.id,
          email: members.email,
          removedAt: members.removedAt,
        })
        .from(members)
        .where(eq(members.id, memberId.data))
        .for("update");
      if (!target) return "missing" as const;
      if (!target.removedAt) return "not_removed" as const;
      if (isErased(target.email)) return "done" as const;

      await tx.delete(sessions).where(eq(sessions.memberId, target.id));
      await tx
        .delete(pushSubscriptions)
        .where(eq(pushSubscriptions.memberId, target.id));
      await tx.delete(memberRoles).where(eq(memberRoles.memberId, target.id));
      // Their internship tracker is personal data too: the link and the dates go with them,
      // and so does a sheet the app's robot account made for them (deleted after this commits).
      const owned = await tx
        .select({ sheetId: internshipTrackers.sheetId })
        .from(internshipTrackers)
        .where(
          and(
            eq(internshipTrackers.memberId, target.id),
            eq(internshipTrackers.ownedByApp, true),
          ),
        );
      ownedSheets.push(...owned.map((row) => row.sheetId));
      await tx
        .delete(internshipApplications)
        .where(eq(internshipApplications.memberId, target.id));
      await tx
        .delete(internshipActivity)
        .where(eq(internshipActivity.memberId, target.id));
      await tx
        .delete(internshipWins)
        .where(eq(internshipWins.memberId, target.id));
      await tx
        .delete(internshipTrackers)
        .where(eq(internshipTrackers.memberId, target.id));
      if (await hasHistory(tx, target.id)) {
        await tx
          .update(members)
          .set({
            email: `erased-${target.id}@${ERASED_DOMAIN}`,
            name: null,
            pictureUrl: null,
            firstLoginAt: null,
          })
          .where(eq(members.id, target.id));
      } else {
        await tx.delete(members).where(eq(members.id, target.id));
      }
      return "done" as const;
    });

    // The erase went through, so the sheets the app made for them can go too (never throws).
    if (outcome === "done") {
      for (const sheetId of ownedSheets) void deleteOwnedSheet(sheetId);
    }
    if (outcome === "missing") {
      res.status(404).json({ error: "Member not found" });
    } else if (outcome === "not_removed") {
      res.status(409).json({
        error: "Remove them first. Only removed members can be erased",
      });
    } else {
      res.status(204).end();
      ringRoles();
      void ringVotes("vote-changed");
    }
  },
);

const canVoteBody = z.object({ canVote: z.boolean() });

// PATCH /api/members/:id/can-vote: an officer (or admin) switches a member's right to vote on
// or off. The bylaws only let members who meet the quarter's voting requirements vote, and
// the chapter's officers are the ones who know who does, so this is a plain switch they
// control. It is checked fresh on every answer (see the votes routes), so turning someone off
// takes effect straight away, even in the middle of a vote. Their earlier answer stays.
membersRouter.patch(
  "/:id/can-vote",
  requireLogin,
  requirePermission("members.setVoting"),
  validateBody(canVoteBody),
  async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    const { canVote } = req.body as z.infer<typeof canVoteBody>;

    const [member] = await db
      .select({ removedAt: members.removedAt })
      .from(members)
      .where(eq(members.id, id.data));
    if (!member) {
      res.status(404).json({ error: "Member not found" });
      return;
    }
    if (member.removedAt) {
      res
        .status(409)
        .json({ error: "That member was removed. Add them again first" });
      return;
    }

    await db.update(members).set({ canVote }).where(eq(members.id, id.data));
    res.status(204).end();
    // Open Votes pages re-ask, so the Yes/No buttons and the pop-up appear or go away, and
    // other officers' member lists update. Never throws.
    void ringVotes("vote-changed");
    void ringMemberList("list-changed");
  },
);
