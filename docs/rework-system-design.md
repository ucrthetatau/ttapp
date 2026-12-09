# System design: Leaderboard and Productivity rework

**Summary.** High-level design for the work described in [rework-announcements-productivity-design.md](rework-announcements-productivity-design.md). Members keep their internship applications in a **template Google Sheet** (the source of truth). When a member opens the app, the backend re-reads _their own_ sheet through the chapter's existing Google service account and saves a derived copy (stage and a date per stage, never the company) in our database. The leaderboard, weekly board, streaks and milestones are computed on read from those saved rows, by two separate backend endpoints so private details never leave the server. The gym busy number is a shared in-memory cache on the backend, like the study-room grid. Shipping is three pull requests. No visual was drawn.

**This grill supersedes** the earlier doc where it implied logging applications in the app (the "mark an Offer" checkbox, "move an application forward" taps): data entry is now in the sheet; the app is read-only for the board, plus one small in-app button for the offer announcement.

## Terms

- **Source of truth**: the one place a fact is really stored; here the member's own sheet for applications, the rec site for gym busyness. Avoid: copy, cache.
- **Saved copy**: the rows we store in our database from a member's sheet. Derived, safe to rebuild. Avoid: the data, the tracker.
- **Pull on open**: re-reading a member's sheet when that member opens the app. Avoid: sync, polling.
- **Stage timestamps**: one nullable date per stage on each application (applied, online assessment, interview, offer). Avoid: status.
- **Trust boundary**: the line between code we control (backend) and code we do not (a phone); secrets never cross it. Avoid: hiding in the UI.

## Why

The user wants to learn system design and asked to be grilled on the high-level design before any coding. In their words: people apply and fill trackers on laptops, never phones, so a sheet is better; and the backend only needs to fetch on open, since that is the only time the sheet will have changed. They also asked that mistakes be undoable.

## Locked decisions

### 1. Stage storage: one row per application with a timestamp column per stage

| Option                                              | User experience | Technical correctness | Risk  | Cost  |
| --------------------------------------------------- | --------------- | --------------------- | ----- | ----- |
| A. Single stage column, overwritten                 | good            | poor                  | poor  | good  |
| B. Append-only stage-events table                   | good            | good                  | good  | mixed |
| **C. One row, nullable timestamp column per stage** | good            | good                  | mixed | good  |

**Decision: C.** Stages only move forward and there are four, so four timestamps give the full history (weekly points, first-interview date) without a join. Rejected: **A**, the weekly board cannot be answered after an overwrite; **B**, right if stages could repeat or branch, which this points table does not need. Undo (user's request): clearing the newest stage timestamp, one stage at a time; "applied" cannot be undone, only the application removed. With the sheet as source of truth, undo is simply changing the dropdown or clearing the date, and the next pull reflects it. Accepted weakness: a fifth stage is a migration, and a backwards move needs a rule to clear later timestamps.

### 2. Leaderboard: computed on read from saved rows

| Option                                                            | User experience | Technical correctness | Risk | Cost |
| ----------------------------------------------------------------- | --------------- | --------------------- | ---- | ---- |
| **A. One SQL query sums points per member (total and this week)** | good            | good                  | good | good |
| B. Stored points total per member, updated on change              | good            | mixed                 | poor | good |
| C. Compute on read plus one-minute server cache                   | good            | good                  | good | good |

**Decision: A.** At about 100 members a sum takes a millisecond, and a number computed fresh cannot disagree with its source. Rejected: **B**, the answer when reads are too slow and a way for totals to drift; **C**, an unneeded cache (the study-room cache exists because LibCal is slow and third-party). Reopen if the chapter grows to thousands. Computed from saved rows, never from other members' sheets.

### 3. Privacy is enforced in the backend API

| Option                                                                                                        | User experience | Technical correctness | Risk | Cost  |
| ------------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ---- | ----- |
| **A. Two endpoints: "mine" returns full rows for the caller only; "leaderboard" returns name, photo, points** | good            | good                  | good | good  |
| B. Row-level security policies per member                                                                     | good            | mixed                 | good | mixed |
| C. API returns everything, frontend hides fields                                                              | good            | poor                  | poor | good  |

**Decision: A.** Matches every other feature (routes with checks in `backend/src/common`). Rejected: **B**, the app has no per-member database identity, so policies would be hard to apply; **C**, a phone is outside the trust boundary and would receive the secret. Rule: the leaderboard query selects only the public columns by name, never `select *`. Further, because company is never stored (decision 4), there is nothing private of that kind to leak from the database at all.

### 4. Source of truth for applications: the member's template sheet, pulled on open

| Option                                                                                                                  | User experience | Technical correctness | Risk  | Cost  |
| ----------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ----- | ----- |
| A. In-app logging only; sheet import later                                                                              | mixed           | good                  | good  | good  |
| **B. Template sheet is the source; backend reads the member's own sheet on their open; app is read-only for the board** | good            | mixed                 | mixed | mixed |
| C. Both as equals with two-way sync                                                                                     | good            | poor                  | poor  | poor  |

**Decision: B.** Rejected: **A**, optimized for phones while the user says tracking happens on laptops; **C**, two-way sync is where data gets lost. Design points:

- **The template** has a stage dropdown and one date column per stage, so typos cannot decide rankings. Company and role are in the sheet but never read into our database.
- **Reading** uses the chapter's service account (`backend/src/features/dashboard/google.ts`, Viewer access, spreadsheets.readonly). The member shares their sheet with that address, as officers already do for dashboard sources. No new Google login.
- **Pull on open** (user's decision): a member's own sheet is re-read when that member opens the app, and the derived rows (stage, dates, no company) replace their saved copy. The leaderboard never reads other members' sheets. Consequence: someone's points update only the next time they open the app; a Refresh button on your own row covers impatience.
- **Failure mode:** a broken template (deleted column) shows a clear "your sheet looks off: fix column X" message and keeps the last good saved copy; it never wipes the member's points.
- **In-app writes:** only the offer-announcement button ("Tell the chapter", names the member, no company).
- Accepted weaknesses: points lag edits until the member next opens the app; one more Google read per member open; reading depends on the service account's access.

### 5. Gym busy number: shared server cache

| Option                                                             | User experience | Technical correctness | Risk  | Cost  |
| ------------------------------------------------------------------ | --------------- | --------------------- | ----- | ----- |
| **A. Backend fetches the feed, shares one copy for a few minutes** | good            | good                  | good  | good  |
| B. Scheduled job stores readings for "busier than usual"           | good            | mixed                 | mixed | mixed |
| C. Each request calls the feed                                     | mixed           | poor                  | poor  | mixed |

**Decision: A** (the user asked whether this is a cache: yes, a saved in-memory answer reused until too old; it is not the source of truth, so it is safe to lose on restart). Rejected: **B** (reopen if members ask for "usually busy at this hour"), **C** (hammers a third-party site). Reuses code from `gym-busy-status` branch and the study-room cache pattern. Show the last good number if the feed fails.

## Routine choices

- **Q6 Rollout:** three pull requests: (1) hide Announcements, rename Library to Productivity, Home placeholder card; (2) leaderboard end to end; (3) gym card.

## Verified facts

- The backend already reads Google Sheets as a service account: `backend/src/features/dashboard/google.ts` (key in `GOOGLE_SERVICE_ACCOUNT_JSON`, scope `spreadsheets.readonly`); `sheets.ts` and `routes.ts` under `features/dashboard`. Column mapping is saved by header text, not letter.
- Backend features live in `backend/src/features/*`; shared helpers in `backend/src/common` (including `permissions.ts`, `push.ts`, `doorbell.ts`, `pnm.ts`).
- All tables are created with row-level security enabled in `backend/src/common/db/schema.ts`.

## Risks

- Members must follow the template; mitigated by a dropdown template and a clear error.
- Staleness: points on the board lag until the member opens the app.
- Sheet sharing step is friction for members who forget to share with the service account address.
- Self-reported stages can be inflated (sheet is private, so officers cannot check without being shared).
- Gym feed is unofficial and its percent is unverified; needs `GYM_SRC_ACCOUNT_KEY`.

## Deferred

- **Stored readings and "busier than usual":** reopen if members ask.
- **In-app logging for phones:** reopen if members say they want it.
- **Caching the leaderboard:** reopen if the chapter grows large.
- **Week boundary and time zone, template layout, exact table columns:** decide at build.

## Open threads

None.
