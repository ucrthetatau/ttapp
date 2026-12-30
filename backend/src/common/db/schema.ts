// Database schema: every table, relationship, and rule the database enforces.
// Change this file, then run `npm run db:generate -w backend` to create a migration.
//
// Every table has Row Level Security on with no policies. That blocks Supabase's public
// web API from reading or writing any table; our backend connects with the database
// password, which bypasses RLS. Keep .enableRLS() on every new table.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Raw bytes (a picture). The driver hands them back as a Buffer.
const bytea = customType<{ data: Buffer }>({
  dataType: () => "bytea",
});

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// Members double as the allowlist: officers add an email, login fills in the rest.
// Removing someone sets removed_at (soft delete) so their posts and history stay.
export const members = pgTable(
  "members",
  {
    id: id(),
    email: text("email").notNull().unique(),
    name: text("name"), // filled in at first login
    // The link to their Google profile photo, refreshed at every sign-in. Only the link is kept.
    // Null when Google sent none (they then show initials) or after the member is erased.
    pictureUrl: text("picture_url"),
    firstLoginAt: timestamp("first_login_at", { withTimezone: true }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    // Whether this member may answer votes. Officers switch it; the bylaws tie voting to
    // meeting each quarter's voting requirements.
    canVote: boolean("can_vote").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    // Login matches by normalized email, so store it that way.
    check(
      "members_email_normalized",
      sql`${t.email} = lower(trim(${t.email}))`,
    ),
    // The photo is shown to other members as an image address, so only an https address on
    // Google's own picture host may be stored. Same rule as safePictureUrl in the backend.
    check(
      "members_picture_google",
      sql`${t.pictureUrl} is null or (length(${t.pictureUrl}) <= 2000 and ${t.pictureUrl} ~ '^https://[a-z0-9-]+([.][a-z0-9-]+)*[.]googleusercontent[.]com/')`,
    ),
  ],
).enableRLS();

// Role names live in their own table so new roles can be added as rows.
export const roles = pgTable("roles", {
  id: id(),
  name: text("name").notNull().unique(), // member, officer, president, admin, pnm
}).enableRLS();

// One row per person per role; a person can hold several roles.
export const memberRoles = pgTable(
  "member_roles",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [unique("member_roles_once").on(t.memberId, t.roleId)],
).enableRLS();

export const votes = pgTable(
  "votes",
  {
    id: id(),
    title: text("title").notNull(),
    // Which bylaw rule decides this vote (see shared/src/voteKinds.ts).
    kind: text("kind").notNull(),
    // The percentage the kind maps to, saved so an old vote still shows what it needed.
    thresholdPercent: integer("threshold_percent").notNull(),
    // How many members were present when the vote opened (a copy of the headcount).
    presentCount: integer("present_count").notNull(),
    // How many of those present the Regent said are abstaining (stepped out, not following).
    // The vote is measured against present minus this. A plain number: nobody is named.
    abstainCount: integer("abstain_count").notNull().default(0),
    status: text("status").notNull().default("open"),
    result: text("result"), // empty while open; pass or fail once closed
    // True when the Regent broke a tie to decide the result.
    tiebreak: boolean("tiebreak").notNull().default(false),
    createdAt: createdAt(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "votes_threshold_range",
      sql`${t.thresholdPercent} between 1 and 100`,
    ),
    check("votes_status_valid", sql`${t.status} in ('open', 'closed')`),
    check(
      "votes_kind_valid",
      sql`${t.kind} in ('majority', 'discussion', 'midway', 'overturn_midway', 'final', 'overturn_final')`,
    ),
    check("votes_present_count_positive", sql`${t.presentCount} >= 1`),
    // At least one member is always counted.
    check(
      "votes_abstain_count_valid",
      sql`${t.abstainCount} >= 0 and ${t.abstainCount} < ${t.presentCount}`,
    ),
    check(
      "votes_result_matches_status",
      sql`(${t.status} = 'open' and ${t.result} is null) or (${t.status} = 'closed' and ${t.result} in ('pass', 'fail'))`,
    ),
    // Only one vote can be open at a time.
    uniqueIndex("votes_one_open")
      .on(t.status)
      .where(sql`${t.status} = 'open'`),
  ],
).enableRLS();

// "Who is present": the headcount the president sets once for a meeting. It is one row (the
// id is always 1). It expires by itself: the backend treats it as unset when the last
// activity (this row changing, or a vote opening or closing) is more than 90 minutes old.
export const meetingHeadcount = pgTable(
  "meeting_headcount",
  {
    id: integer("id").primaryKey().default(1),
    presentCount: integer("present_count").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("meeting_headcount_one_row", sql`${t.id} = 1`),
    check("meeting_headcount_positive", sql`${t.presentCount} >= 1`),
  ],
).enableRLS();

// Who voted what. President-only: never expose these rows to other members.
// Deleting a vote deletes its responses ("wipes everything").
export const voteResponses = pgTable(
  "vote_responses",
  {
    id: id(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    answer: boolean("answer").notNull(), // true = yes
    createdAt: createdAt(),
  },
  (t) => [unique("vote_responses_once").on(t.voteId, t.memberId)],
).enableRLS();

// Feed posts. Deleting sets deleted_at (soft delete) so posts can be restored.
export const posts = pgTable(
  "posts",
  {
    id: id(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => members.id),
    // A short headline. New posts always have one; posts from before titles existed have none.
    title: text("title"),
    // The words. May be empty for a post that is only a title (new posts); old posts always
    // have words. The checks below make sure a post never has neither.
    body: text("body").notNull(),
    hasRsvp: boolean("has_rsvp").notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }), // null until the author edits it
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "posts_has_content",
      sql`length(trim(${t.body})) > 0 or (${t.title} is not null and length(trim(${t.title})) > 0)`,
    ),
    check("posts_body_max_length", sql`length(${t.body}) <= 2000`),
    check(
      "posts_title_ok",
      sql`${t.title} is null or (length(trim(${t.title})) > 0 and length(${t.title}) <= 80)`,
    ),
  ],
).enableRLS();

// RSVPs are public, unlike vote responses. One per member per post.
export const rsvps = pgTable(
  "rsvps",
  {
    id: id(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    answer: boolean("answer").notNull(), // true = yes
    createdAt: createdAt(),
  },
  (t) => [unique("rsvps_once").on(t.postId, t.memberId)],
).enableRLS();

// Who has seen which announcement: one row the first time an announcement was on a member's
// screen. Public to every member, like RSVPs. The author's own views are never recorded.
export const postViews = pgTable(
  "post_views",
  {
    id: id(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    // When they first saw it: the newest viewers come first in the photo row.
    createdAt: createdAt(),
  },
  (t) => [unique("post_views_once").on(t.postId, t.memberId)],
).enableRLS();

export const driveLinks = pgTable(
  "drive_links",
  {
    id: id(),
    label: text("label").notNull(),
    url: text("url").notNull(),
    createdAt: createdAt(),
  },
  (t) => [check("drive_links_https", sql`${t.url} like 'https://%'`)],
).enableRLS();

// Where the dashboard reads from. Kinds:
//   dues, requirements  one Google Sheet tab each (at most one of each; saving a new link
//                       replaces the old). google_id is the spreadsheet ID and tab_gid the
//                       tab, both taken from the address-bar link an officer pasted.
//   calendar            a Google Calendar (up to 10; the limit is checked in code).
//                       google_id is the calendar ID.
// threshold only applies to requirements: the percentage at or above which a member is
// "on track". Only IDs are stored, never the pasted link itself or any Google key.
export const dashboardSources = pgTable(
  "dashboard_sources",
  {
    id: id(),
    kind: text("kind").notNull(),
    label: text("label").notNull(),
    googleId: text("google_id").notNull(),
    tabGid: integer("tab_gid"),
    // Sheets only: which column holds what, saved as the column's HEADER TEXT (not its letter),
    // so a sheet can be rearranged. Keys: person, and status, charged, paid (dues) or percent
    // (requirements). A person column called EMAIL matches by email, any other by name. Null on older rows: the template's
    // default header names are used then.
    columns: jsonb("columns").$type<Record<string, string>>(),
    threshold: integer("threshold"),
    // Calendars only: who sees its events on Home. "brothers" (the default, so nothing changed
    // for anyone when audiences arrived), "pnm" (Potential New Members only) or "everyone".
    // Sheets are always brothers: only brothers have dues and requirements.
    audience: text("audience").notNull().default("brothers"),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "dashboard_sources_audience",
      sql`${t.audience} in ('brothers', 'pnm', 'everyone')`,
    ),
    check(
      "dashboard_sources_kind",
      sql`${t.kind} in ('dues', 'requirements', 'calendar')`,
    ),
    // Sheets need a tab; calendars have none. Only requirements have a threshold.
    check(
      "dashboard_sources_tab",
      sql`(${t.kind} = 'calendar') = (${t.tabGid} is null)`,
    ),
    check(
      "dashboard_sources_threshold",
      sql`(${t.kind} = 'requirements') = (${t.threshold} is not null) and (${t.threshold} is null or ${t.threshold} between 0 and 100)`,
    ),
    // One dues source and one requirements source; calendars are not limited here.
    uniqueIndex("dashboard_sources_one_sheet")
      .on(t.kind)
      .where(sql`${t.kind} in ('dues', 'requirements')`),
    uniqueIndex("dashboard_sources_calendar_once")
      .on(t.googleId)
      .where(sql`${t.kind} = 'calendar'`),
  ],
).enableRLS();

// Web Push subscriptions: one row per browser or installed app that turned notifications on.
// A member can have several (phone, laptop). The endpoint is the push service's address for
// that one browser, and the two keys let us encrypt the message so only that browser can read
// it. The endpoint is unique: if the same browser signs in as someone else, the row moves.
// Code-enforced (not DB): removing or erasing a member deletes their rows, and the sender
// deletes a row when the push service says the browser is gone (404 or 410).
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("push_subscriptions_https", sql`${t.endpoint} like 'https://%'`),
    // Sending looks up rows by member.
    index("push_subscriptions_member_id_idx").on(t.memberId),
  ],
).enableRLS();

// One row each time an officer sends the dues reminder to everyone who owes. It only exists so
// the pop-up can say "Last sent ... by ..." and pre-fill the due date; the reminders themselves
// are not stored. due_date is the day the officer typed, kept as a plain date (no time zone).
export const duesReminderSends = pgTable("dues_reminder_sends", {
  id: id(),
  sentBy: uuid("sent_by")
    .notNull()
    .references(() => members.id),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  // How many members got at least one notification out.
  reminded: integer("reminded").notNull(),
  createdAt: createdAt(),
}).enableRLS();

// Where dues are paid. One row, like meeting_headcount; no row means the Pay button is off. It is
// not part of the dues row in dashboard_sources, because pasting a new sheet replaces that row
// every quarter. Whoever is named here receives the chapter's money, so the row keeps who changed
// it last. The cashtag is stored without its "$"; the same rule is CASHTAG_PATTERN in shared.
export const duesPayment = pgTable(
  "dues_payment",
  {
    id: integer("id").primaryKey().default(1),
    cashtag: text("cashtag").notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => members.id),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("dues_payment_one_row", sql`${t.id} = 1`),
    check(
      "dues_payment_cashtag",
      sql`${t.cashtag} ~ '^[A-Za-z0-9_-]{1,20}$' and ${t.cashtag} ~ '[A-Za-z]'`,
    ),
  ],
).enableRLS();

// The version of the "turn on notifications" pop-up. One row, like meeting_headcount. Each phone
// remembers the highest version it has already shown the pop-up for; an officer pressing "show it
// again" raises this number, so every phone that saw an older one is eligible again. The
// pop-up still only appears for people who need it (notifications off), so raising it never
// bothers someone who already turned them on. No row yet means version 1.
export const notificationPrompt = pgTable(
  "notification_prompt",
  {
    id: integer("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("notification_prompt_one_row", sql`${t.id} = 1`),
    check("notification_prompt_version_positive", sql`${t.version} >= 1`),
  ],
).enableRLS();

// Login sessions. The cookie holds a long random token; only its SHA-256 hash is stored here,
// so reading this table (a teammate, a backup) can't be used to sign in as someone else.
// expires_at slides: each request pushes it 30 days out.
// Code-enforced (not DB): removing a member also deletes their sessions, and the per-request
// lookup rejects anyone with removed_at set.
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      "sessions_expires_after_created",
      sql`${t.expiresAt} > ${t.createdAt}`,
    ),
    // Sign out one member everywhere: delete by member_id.
    index("sessions_member_id_idx").on(t.memberId),
    // The cleanup job deletes expired rows.
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
).enableRLS();

// When each scheduled job last ran, so a missed run can catch up.
export const jobRuns = pgTable("job_runs", {
  jobName: text("job_name").primaryKey(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
}).enableRLS();

// Notifications sent on a clock (birthdays, the morning events summary). The backend checks every
// 5 minutes what is due; before sending it claims a key here ("birthdays:2026-12-15"). The key
// is the primary key, so a repeated tick, a retry or two servers can never send the same thing
// twice. Old rows are harmless and tiny.
export const scheduledSends = pgTable("scheduled_sends", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

// The Featured row at the top of Home: links and pictures members want everyone to see right
// now. A "link" opens an address; an "image" is only a picture (shown fullscreen). A link may
// carry a cover picture (fetched from the page, or uploaded). The picture bytes live here,
// already shrunk by the phone, and are served through the backend, never hotlinked.
// Removing an item is a soft delete (deleted_at, bytes cleared) so it still counts toward a
// member's one-new-item-a-week limit; otherwise add, delete, add would get around it.
export const featuredItems = pgTable(
  "featured_items",
  {
    id: id(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => members.id),
    kind: text("kind").notNull(), // "link" | "image"
    title: text("title").notNull(),
    url: text("url"), // links only
    imageData: bytea("image_data"),
    imageType: text("image_type"), // "image/jpeg", "image/png" or "image/webp"
    // Where it sits in the row: lowest first. New items go to the back; officers can reorder.
    position: integer("position").notNull().default(0),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check("featured_items_kind", sql`${t.kind} in ('link', 'image')`),
    check(
      "featured_items_title_length",
      // A link needs a title; a picture on its own may have none (stored as an empty string).
      sql`length(trim(${t.title})) <= 80 and (${t.kind} = 'image' or length(trim(${t.title})) >= 1)`,
    ),
    check(
      "featured_items_https",
      sql`${t.url} is null or ${t.url} like 'https://%'`,
    ),
    check(
      "featured_items_image_type",
      sql`(${t.imageData} is null) = (${t.imageType} is null)`,
    ),
    // A live link has an address; a live image has a picture and no address.
    check(
      "featured_items_shape",
      sql`${t.deletedAt} is not null
        or (${t.kind} = 'link' and ${t.url} is not null)
        or (${t.kind} = 'image' and ${t.url} is null and ${t.imageData} is not null)`,
    ),
    index("featured_items_by_member").on(t.createdBy, t.createdAt),
  ],
).enableRLS();

// A member's internship tracker: the Google Sheet they keep their applications in. The sheet
// is the source of truth; we only save the link and a derived copy of the dates (see
// internship_applications). One per member.
export const internshipTrackers = pgTable(
  "internship_trackers",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    // Only the file and tab numbers are kept, never the pasted address.
    sheetId: text("sheet_id").notNull(),
    sheetGid: integer("sheet_gid").notNull(),
    // True when the app's robot account made and owns the sheet (the "Make my tracker" button);
    // such a sheet is deleted when the member is erased.
    ownedByApp: boolean("owned_by_app").notNull().default(false),
    // Applications a week they aim for; a week meeting it extends their streak.
    weeklyGoal: integer("weekly_goal").notNull().default(3),
    // Whether this member's new applications show in the one-row feed on the Applications page.
    showInFeed: boolean("show_in_feed").notNull().default(true),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    // Why the last read failed; null when it worked. The saved rows are from the last good read.
    lastError: text("last_error"),
    // Rows left out of the last read and why (row number and reason, never the company).
    skipped: jsonb("skipped")
      .$type<{ row: number; reason: string }[]>()
      .notNull()
      .default([]),
    createdAt: createdAt(),
  },
  (t) => [
    unique("internship_trackers_one_per_member").on(t.memberId),
    check("internship_trackers_goal", sql`${t.weeklyGoal} between 1 and 25`),
  ],
).enableRLS();

// The copy of a member's sheet we keep: one row per application with the date it reached each
// stage. Replaced as a whole every time their sheet is read. There is deliberately no company
// or role column: those stay in the member's own sheet.
export const internshipApplications = pgTable(
  "internship_applications",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    appliedOn: date("applied_on", { mode: "string" }).notNull(),
    assessmentOn: date("assessment_on", { mode: "string" }),
    interviewOn: date("interview_on", { mode: "string" }),
    offerOn: date("offer_on", { mode: "string" }),
  },
  (t) => [index("internship_applications_by_member").on(t.memberId)],
).enableRLS();

// The one-row feed: each time a read finds more recent applications than were saved, one row
// records how many and when the app noticed. Only the latest row of the day is ever shown.
export const internshipActivity = pgTable(
  "internship_activity",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    count: integer("count").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("internship_activity_count", sql`${t.count} > 0`),
    index("internship_activity_by_time").on(t.createdAt),
  ],
).enableRLS();

// One row per week whose ring winners have been told by push. The row is inserted first, and
// only the request that inserted it sends, so a week is announced at most once.
export const internshipRingAnnouncements = pgTable(
  "internship_ring_announcements",
  {
    weekStart: date("week_start", { mode: "string" }).primaryKey(),
    sentAt: createdAt(),
  },
).enableRLS();

// A win: a new online assessment, interview or offer the member's sheet showed. The tracker
// asks "share it with the chapter?"; either answer is saved here so they are not asked again.
// shared = true puts it in the Wins feed (name and stage only, never the company). stage_count
// is how many applications had reached that stage at the time, so the next win for the same
// stage is a higher count. A baseline row (shared = false) is saved when a sheet is first
// connected, so old dates are not offered as news.
export const internshipWins = pgTable(
  "internship_wins",
  {
    id: id(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    stage: text("stage").notNull(), // "assessment" | "interview" | "offer"
    stageCount: integer("stage_count").notNull(),
    shared: boolean("shared").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "internship_wins_stage",
      sql`${t.stage} in ('assessment', 'interview', 'offer')`,
    ),
    index("internship_wins_by_member").on(t.memberId, t.stage),
    index("internship_wins_by_time").on(t.createdAt),
  ],
).enableRLS();
