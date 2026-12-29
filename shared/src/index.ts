// Types shared by the frontend and backend.
// Change a type here and both sides show errors wherever it no longer fits.

import type { VoteKind } from "./voteKinds.ts";
export * from "./dashboard.ts";
export * from "./doorbell.ts";
export * from "./gym.ts";
export * from "./push.ts";
export * from "./internships.ts";
export * from "./studyRooms.ts";
export * from "./voteKinds.ts";

/**
 * The roles. Every active brother is a "member"; officer, president and admin are granted by an
 * admin. "pnm" (Potential New Member) is a separate role for someone not yet initiated: they
 * never hold "member", so none of a brother's actions reach them.
 */
export type Role = "member" | "officer" | "president" | "admin" | "pnm";

/** Response from GET /api/auth/me: who is signed in and what roles they hold. */
export type MeResponse = {
  name: string | null; // filled in from Google at first sign-in, if Google sent one
  email: string;
  /** Their Google photo link, or null (then their initials show). */
  picture: string | null;
  roles: Role[];
  /**
   * Which version of the "turn on notifications" pop-up is current. A phone that has only seen
   * an older version shows the pop-up again (if it still needs it). Officers raise it.
   */
  notificationPromptVersion: number;
};

/**
 * Response from GET /api/push/prompt (officers): the pop-up's current version and how many
 * active members have at least one device with notifications on.
 */
export type NotificationPromptStatus = {
  version: number;
  withNotifications: number;
  activeMembers: number;
};

/** One row of the member list. Removed members stay in the list with removedAt set. */
export type MemberSummary = {
  id: string;
  email: string;
  name: string | null; // null until their first sign-in
  roles: Role[]; // an active brother always holds "member"; a Potential New Member holds only "pnm"; the rest are granted
  removedAt: string | null; // ISO timestamp, or null while they are an active member
  canVote: boolean; // whether an officer has left their right to answer votes switched on
  erased: boolean; // personal data cleared; only the empty row is kept for history
};

/** Response from GET /api/members: everyone ever added, active and removed. */
export type MembersResponse = {
  members: MemberSummary[];
};

/** Body of POST /api/members: potentialNewMember adds them as a Potential New Member instead of a brother. */
export type AddMemberBody = {
  email: string;
  potentialNewMember?: boolean;
};

/** Response from POST /api/members. restored is true when a removed member came back. */
export type AddMemberResponse = {
  id: string;
  email: string;
  restored: boolean;
};

/**
 * What happened to one email in a bulk add.
 *   added           new member
 *   restored        was removed, now back
 *   already_member  already an active member, nothing changed
 *   invalid         not a valid email address
 *   duplicate       the same email appeared earlier in this list (the first one counted)
 */
export type BulkAddStatus =
  "added" | "restored" | "already_member" | "invalid" | "duplicate";

/** The result for one pasted email. email is the cleaned-up address, or the text as pasted if invalid. */
export type BulkAddResult = {
  email: string;
  status: BulkAddStatus;
};

/** Response from POST /api/members/bulk: one result per email sent, in the same order. */
export type BulkAddMembersResponse = {
  results: BulkAddResult[];
};

/** One shared chapter link, shown on the Links page. */
export type DriveLink = {
  id: string;
  label: string;
  url: string; // always starts with https://
};

/** Response from GET /api/drive-links: every link, sorted by label. */
export type DriveLinksResponse = {
  links: DriveLink[];
};

/** How many items Featured holds at once. Adding to a full Featured is refused until one is removed. */
export const FEATURED_MAX = 5;

/** One card in the Featured row on Home. */
export type FeaturedItem = {
  id: string;
  kind: "link" | "image";
  title: string; // empty for a picture added without one
  url: string | null; // links only; always starts with https://
  site: string | null; // links only: the address's host, e.g. "docs.google.com"
  imagePath: string | null; // where to load the picture from (same site), or null for none
  createdAt: string; // ISO timestamp
  canEdit: boolean; // true only for whoever added it
  canDelete: boolean; // whoever added it, and officers and admins
};

/**
 * Response from GET /api/featured: in the order officers set (new items join the back). nextAddAt is when this member may add another
 * item (ISO timestamp), or null when they may add now; officers and admins are always null.
 */
export type FeaturedResponse = {
  items: FeaturedItem[];
  canAdd: boolean; // brothers; a Potential New Member only looks
  canReorder: boolean; // officers and admins
};

/**
 * Response from GET and PUT /api/votes/headcount: how many members the president said are
 * present. null when it was never set or has expired (90 minutes without activity).
 */
export type HeadcountResponse = {
  presentCount: number;
  /** When it expires if nothing happens before then. */
  expiresAt: string;
} | null;

/** Response from POST /api/votes: the id of the vote that was just opened. */
export type OpenVoteResponse = {
  id: string;
};

/** One closed vote in the recent results everyone can read: turnout and pass or fail, nothing more. */
export type PastVote = {
  id: string;
  title: string;
  kind: VoteKind;
  result: "pass" | "fail";
  /** True when the Regent broke a tie to decide it. */
  tiebreak: boolean;
  closedAt: string; // ISO timestamp
  /** How many answered. */
  answered: number;
  /** How many were present when it closed. */
  presentCount: number;
  /** How many of them the Regent said were abstaining (not counted). */
  abstainCount: number;
};

/** One meeting's worth of closed votes: no gap longer than 4 hours between one closing and the next opening. */
export type VoteSession = {
  /** When the first vote of the session opened. */
  startedAt: string; // ISO timestamp
  /** When the last vote of the session closed. */
  endedAt: string; // ISO timestamp
  /** The votes in the order they happened. */
  votes: PastVote[];
};

/** Response from GET /api/votes: the most recent sessions, newest first. */
export type PastVotesResponse = {
  sessions: VoteSession[];
};

/**
 * Response from GET /api/votes/:id/details: the Regent's private view of a closed vote, with
 * the exact split and who answered what. Only the president role can ask for it.
 */
export type VoteDetailsResponse = {
  id: string;
  title: string;
  kind: VoteKind;
  result: "pass" | "fail";
  tiebreak: boolean;
  presentCount: number;
  abstainCount: number;
  yes: number;
  no: number;
  /** Everyone who answered, by name (or "Former member" if erased). */
  answers: { name: string; answer: boolean }[];
};

/** Response from POST /api/votes/:id/close: the stored outcome. Never the yes/no counts. */
export type CloseVoteResponse = {
  result: "pass" | "fail";
};

/**
 * The open vote, as every member sees it: turnout only, never who voted or the yes/no split.
 * myAnswer is the signed-in member's own answer.
 */
export type CurrentVote = {
  id: string;
  title: string;
  kind: VoteKind;
  /** The percentage this kind maps to, saved on the vote (50 for a majority). */
  thresholdPercent: number;
  /** How many members were present when the vote opened. */
  presentCount: number;
  /** How many of them are abstaining; the vote is measured against present minus this. */
  abstainCount: number;
  /** How many yes answers it needs, from the shared rule and present minus abstaining. */
  yesNeeded: number;
  myAnswer: "yes" | "no" | "none";
  /** False for the Regent and for members switched off. Only for hiding the buttons. */
  canAnswer: boolean;
  /** How many answers have been cast. */
  answered: number;
  /** Members who can answer, the "out of" number for turnout. */
  totalMembers: number;
};

/** Response from GET /api/votes/current: null when no vote is open. */
export type CurrentVoteResponse = CurrentVote | null;

/** Response from POST /api/posts: the id of the post that was just created. */
export type CreatePostResponse = {
  id: string;
};

/** One post in the feed, with everything the screen needs to draw it. */
export type Post = {
  id: string;
  title: string | null; // a short headline; null on posts from before titles existed
  body: string; // may be empty when the post is only a title
  createdAt: string; // ISO timestamp
  editedAt: string | null; // ISO timestamp of the last edit, or null if never edited
  hasRsvp: boolean; // true when the post asks people to answer yes or no
  authorName: string; // their name, else their email, or "Former member" if erased
  authorPicture: string | null; // their Google photo link, or null (then initials show)
  yesCount: number;
  noCount: number;
  myAnswer: boolean | null; // your own RSVP: true = yes, false = no, null = none
  seenCount: number; // how many members have seen it (the author never counts)
  seenBy: Viewer[]; // the 5 most recent viewers, newest first, for the photo row
  canEdit: boolean; // true only for the author (officers can delete, not rewrite)
  canDelete: boolean; // true for the author, and for officers and admins
};

/** One member who has seen an announcement, as the photo row shows them. */
export type Viewer = {
  name: string; // their name, else their email, or "Former member" if erased
  picture: string | null; // their Google photo link, or null (then initials show)
};

/** Body of POST /api/posts/seen: announcements that were on this member's screen. */
export type MarkSeenBody = {
  postIds: string[];
};

/** Response from GET /api/posts/:id/views: every viewer's name, newest first. */
export type PostViewsResponse = {
  names: string[];
};

/** Response from GET /api/posts: one page, newest first. */
export type PostsResponse = {
  posts: Post[];
  hasMore: boolean; // true when older posts exist; ask again with ?before=<last createdAt>
};

/** Response from PATCH /api/posts/:id: the saved text and when the post was last edited. */
export type EditPostResponse = {
  title: string | null; // as saved (trimmed)
  body: string; // as saved (trimmed)
  editedAt: string | null; // unchanged text does not count as an edit
};

/** Response from GET /api/posts/:id/rsvps: the names behind the counts, each sorted A to Z. */
export type PostRsvpsResponse = {
  yes: string[];
  no: string[];
};

/** Response from GET /api/health, used to check the backend is running. */
export type HealthResponse = {
  status: "ok";
  time: string; // ISO timestamp, e.g. "2026-10-13T18:30:00.000Z"
  /** The git commit this backend was built from. Null when it is not running on Render. */
  commit: string | null;
};

/** Why a sign-in failed. The backend callback redirects to /sign-in?error=<code>. */
export type SignInError =
  | "cancelled" // pressed Cancel on Google's page
  | "failed" // Google's answer could not be trusted or redeemed
  | "not_member" // the email is not on the member list
  | "server_error"; // our side broke, for example the database is down
