// Types for the Leaderboard page (internship applications). Members keep their applications in
// their own Google Sheet; the backend reads it when they open the app and saves only the stage
// dates (never the company or role). The board shows names and points, nothing else.

/** The four stages, in order. An application has a date for each stage it has reached. */
export const INTERNSHIP_STAGES = [
  "applied",
  "assessment",
  "interview",
  "offer",
] as const;
export type InternshipStage = (typeof INTERNSHIP_STAGES)[number];

/** What each stage is worth. An application earns the points of every stage it has reached. */
export const STAGE_POINTS: Record<InternshipStage, number> = {
  applied: 1,
  assessment: 2,
  interview: 4,
  offer: 30,
};

/** The column titles the member's sheet must have (any order, any other columns). */
export const SHEET_HEADERS: Record<InternshipStage, string> = {
  applied: "Applied",
  assessment: "Online Assessment",
  interview: "Interview",
  offer: "Offer",
};

/** The most applications counted per member; the rest are ignored. */
export const MAX_APPLICATIONS = 300;
export const DEFAULT_WEEKLY_GOAL = 3;
export const MAX_WEEKLY_GOAL = 25;

/** One person on the board. Only what every brother may see. */
export type BoardEntry = {
  memberId: string;
  name: string;
  pictureUrl: string | null;
  points: number; // all time
  weekPoints: number; // this week (Monday to Sunday, Pacific)
  rank: number; // by `points`, ties share a rank
};

/** A "Tell the chapter" announcement on the board, newest first, kept for 7 days. */
export type OfferShout = {
  memberId: string;
  name: string;
  at: string;
};

/** Response from GET /api/internships/board. */
export type BoardResponse = {
  entries: BoardEntry[]; // sorted by all-time points, highest first
  shouts: OfferShout[];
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
  sheetUrl: string | null;
  headers: string[]; // the column titles the sheet needs
  goal: number;
  lastSyncedAt: string | null;
  /** Why the last read failed (the saved numbers below are from before that). */
  syncError: string | null;
  skipped: SkippedRow[];
  counts: Record<InternshipStage, number>;
  points: number;
  weekPoints: number;
  weekApplications: number;
  streak: number; // weeks in a row the goal was met, counting this week once it is met
  rank: number | null;
  members: number; // people on the board
  milestones: Milestone[];
  /** True when there is an offer that has not been announced yet. */
  canAnnounceOffer: boolean;
};
