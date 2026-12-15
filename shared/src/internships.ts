// Types for the Leaderboard page (internship applications). Members keep their applications in
// their own Google Sheet; the backend reads it when they open the app and saves only the stage
// dates (never the company or role). The board shows names and how many jobs each person applied to, nothing else.

/** The four stages, in order. An application has a date for each stage it has reached. */
export const INTERNSHIP_STAGES = [
  "applied",
  "assessment",
  "interview",
  "offer",
] as const;
export type InternshipStage = (typeof INTERNSHIP_STAGES)[number];

/** The column titles the member's sheet must have (any order, any other columns). */
export const SHEET_HEADERS: Record<InternshipStage, string> = {
  applied: "Applied",
  assessment: "Online Assessment",
  interview: "Interview",
  offer: "Offer",
};

/** The Company column title. A row only counts if this cell has something typed in it. */
export const COMPANY_HEADER = "Company";

/** The most applications counted per member; the rest are ignored. */
export const MAX_APPLICATIONS = 300;
export const DEFAULT_WEEKLY_GOAL = 3;
export const MAX_WEEKLY_GOAL = 25;

/** The three stages after applying: a win can be shared for each. */
export const WIN_STAGES = ["assessment", "interview", "offer"] as const;
export type WinStage = (typeof WIN_STAGES)[number];

/** Rings: the week's top three get one, but only with at least this many applications. */
export const MIN_RING_APPLICATIONS = 1;
/** The first Monday rings count from, so earlier weeks never change anyone's history. */
export const RINGS_START = "2026-12-07";

export type RingPlace = "gold" | "silver" | "bronze";

/** A public badge. Listed rarest first. Only things every brother may see (never a stage). */
export type BoardBadge = { key: string; label: string };

/** One person on the board. Only what every brother may see. */
export type BoardEntry = {
  memberId: string;
  name: string;
  pictureUrl: string | null;
  applied: number; // all time: jobs applied to
  weekApplied: number; // this week (Monday to Sunday, Pacific)
  ring: RingPlace | null; // this week's place, if in the top three with enough applications
  ringWeeks: Record<RingPlace, number>; // past weeks finished in each place
  badges: BoardBadge[]; // everything earned, rarest first; the board shows the first two
};

/** A shared win in the feed, newest first, kept for 7 days. Never names the company. */
export type Win = {
  id: string;
  memberId: string;
  name: string;
  stage: WinStage;
  at: string;
};

/** The newest feed activity of today (Pacific), or null when there is none to show. */
export type FeedActivity = {
  name: string; // "You" for the signed-in member's own
  count: number; // applications the app noticed in that read
  ageSeconds: number; // when the app noticed, as seconds before this answer was made
};
export type FeedResponse = { activity: FeedActivity | null };

/** Response from GET /api/internships/board. */
export type BoardResponse = {
  entries: BoardEntry[]; // everyone on the board; the page sorts by the period it shows
  wins: Win[];
  myId: string;
};

export type Milestone = {
  key: string;
  label: string;
  reached: boolean;
};

/** A row of the sheet that was left out, and why. Never includes the company. */
export type SkippedRow = { row: number; reason: string };

/** The signed-in member's own tracker. */
export type MyInternships = {
  connected: boolean;
  /** The address officers share sheets with: the member shares their sheet with it. */
  serviceAccountEmail: string | null;
  /** A "Make a copy" link for the master template, if one is set up on the server. */
  templateUrl: string | null;
  /** True when the app can make a tracker sheet for the member with one tap. */
  canCreate: boolean;
  /** The app made this sheet and shared it with the member (so it is theirs to edit). */
  ownedByApp: boolean;
  sheetUrl: string | null;
  headers: string[]; // the column titles the sheet needs
  goal: number;
  /** Whether the member's new applications show in the feed row. */
  showInFeed: boolean;
  lastSyncedAt: string | null;
  /** Why the last read failed (the saved numbers below are from before that). */
  syncError: string | null;
  skipped: SkippedRow[];
  /** Applications that reached each stage (private to the member). */
  counts: Record<InternshipStage, number>;
  applied: number; // jobs applied to, all time
  weekApplications: number;
  streak: number; // weeks in a row the goal was met, counting this week once it is met
  rank: number | null; // by jobs applied, ties share a rank
  members: number; // people on the board
  milestones: Milestone[];
  /** New stages the sheet shows that the member has not yet answered "share it?" for. */
  pendingWins: WinStage[];
};
