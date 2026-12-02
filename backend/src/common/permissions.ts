import type { Role } from "@ttapp/shared";
import type { NextFunction, Request, Response } from "express";

// Everything a person can be allowed to do. A typo in the map below is a type error.
export type Action =
  | "dashboard.view" // dues, standing and the brother-only Home cards
  | "events.view" // the events calendar on Home (brothers see theirs, Potential New Members theirs)
  | "gym.use" // the SRC gym pass and busy status
  | "posts.view" // read the announcements feed
  | "votes.view" // see the open vote, the headcount and past results
  | "driveLinks.view"
  | "featured.view"
  | "featured.add" // limited to one new item a week unless featured.unlimited
  | "featured.manageOwn" // edit and remove your own items
  | "studyRooms.view"
  | "posts.create"
  | "posts.edit" // your own posts
  | "posts.delete" // your own posts
  | "posts.deleteAny" // anyone's post
  | "posts.rsvp"
  | "votes.answer"
  | "members.manage"
  | "members.setVoting" // switch a member's right to vote on or off
  | "driveLinks.manage"
  | "featured.removeAny" // take down anyone's featured item
  | "featured.unlimited" // add without the one-a-week limit
  | "dashboard.manage" // choose the sheets and calendars the dashboard reads
  | "votes.open"
  | "votes.close"
  | "votes.delete"
  | "votes.viewDetails"
  | "roles.grant";

const memberActions: Action[] = [
  "dashboard.view",
  "events.view",
  "posts.view",
  "votes.view",
  "driveLinks.view",
  "featured.view",
  "featured.add",
  "featured.manageOwn",
  "studyRooms.view",
  "posts.create",
  "posts.edit",
  "posts.delete",
  "posts.rsvp",
  "votes.answer",
];

// A Potential New Member is not a brother: this short list is ALL they get. A new brother
// feature goes in memberActions and never reaches them unless it is added here on purpose.
const pnmActions: Action[] = ["events.view", "studyRooms.view"];

const officerActions: Action[] = [
  "members.manage",
  "members.setVoting",
  "driveLinks.manage",
  "featured.removeAny",
  "featured.unlimited",
  "dashboard.manage",
  "posts.deleteAny",
];

const presidentActions: Action[] = [
  "votes.open",
  "votes.close",
  "votes.delete",
  "votes.viewDetails",
];

// Admin gets whatever officers and presidents can do, so a new officer or president
// action reaches admin automatically. The one exception is seeing individual votes.
const adminActions: Action[] = [
  ...officerActions,
  ...presidentActions.filter((action) => action !== "votes.viewDetails"),
  "roles.grant",
  // TEMPORARY: the SRC gym pass is admin-only while the sign-in from our server to UCR's login
  // page is being debugged (it fails at the "cas-page" step for everyone). To bring it back,
  // move "gym.use" into memberActions and pnmActions and revert the admin-only checks in the
  // frontend (gym/access.ts).
  "gym.use",
];

// What each role allows on its own. A person's roles stack (see can()).
// Every active brother is a "member", so member actions apply to every brother. A Potential
// New Member holds only "pnm" (see loadRoles in auth.ts).
export const rolePermissions: Record<Role, readonly Action[]> = {
  member: memberActions,
  officer: officerActions,
  president: presidentActions,
  admin: adminActions,
  pnm: pnmActions,
};

// True if any one of the person's roles allows the action, so roles stack.
export function can(roles: Role[], action: Action): boolean {
  return roles.some((role) => rolePermissions[role].includes(action));
}

// Put this after requireLogin on any route that needs a specific permission.
export function requirePermission(action: Action) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      // requireLogin did not run first. Refuse rather than let the request through.
      res.status(401).json({ error: "Not signed in" });
      return;
    }
    if (!can(req.auth.roles, action)) {
      res.status(403).json({ error: "Not allowed" });
      return;
    }
    next();
  };
}

// Only the president role may see individual votes. If any other role ever gets
// "votes.viewDetails", refuse to start. Called once from index.ts.
export function assertVotePrivacy() {
  for (const [role, actions] of Object.entries(rolePermissions)) {
    if (role !== "president" && actions.includes("votes.viewDetails")) {
      throw new Error(`Role "${role}" must not have votes.viewDetails`);
    }
  }
}
