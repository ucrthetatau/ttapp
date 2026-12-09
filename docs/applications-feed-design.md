# Applications feed row (design)

**Summary.** The Applications page gets one single row, directly under the page title, that always shows the most recent application activity from the chapter, for example "Dana just applied to an internship · 12s ago". It uses time since the app noticed a member's application count go up, because the app only reads a sheet when that member opens the app. After the first hour it says "applied today" until midnight Pacific, then the row hides until the next activity. Every connected member appears by default, with a switch in Details to opt out. The page checks every 15 seconds while it is on screen. Shared wins (interview, offer) stay hidden and out of this row. Nothing here is built yet; this document is the plan.

## Terms

- **Feed row**: the single line on the Applications page that shows the latest activity. Avoid: Wins feed, ticker, activity log.
- **Activity**: one saved event: a member's application count went up when the app read their sheet, with the time the app noticed. Avoid: win, post.

## Why

"Add back the feed, it should be one row big only and just updates with the most recent update like ___ just applied to an internship ___ secs ago."

## Locked decisions

### 1. "Secs ago" counts from when the app noticed (Q1)

The app reads a member's sheet when that member opens the app (the Applications page re-reads it every time it opens). The Applied column holds a date with no time of day. So the app cannot know when a row was typed; it knows when a read first found more applications than before. Each such read saves one activity, and "secs ago" counts from that moment. If someone adds rows and never opens the app, nothing appears until they do.

| Option                                                  | ux    | correct | risk | cost |
| ------------------------------------------------------- | ----- | ------- | ---- | ---- |
| **A. Time since the app noticed (chosen)**              | good  | mixed   | good | good |
| B. Truly live through Google Drive change notifications | good  | good    | poor | poor |
| C. Show the day instead of seconds                      | mixed | good    | good | good |

Rejected: B, because it needs a public address Google can call, weekly renewal of a watch for every member's sheet, and failure handling, which is a lot for one line of text. C, because it gives up the feel of "just now" that the user asked for. The user's note on this question (the "applied today" fallback) became decision 3.

### 2. Everyone connected appears by default, with an opt-out (Q2)

Every connected member appears in the row, and Details gets a switch ("Show my applications in the feed") to opt out. It needs one new yes/no setting per member. The row names only the person and the fact that they applied, never a company or role.

| Option                                                  | ux   | correct | risk  | cost |
| ------------------------------------------------------- | ---- | ------- | ----- | ---- |
| **A. On by default, with a switch to opt out (chosen)** | good | good    | mixed | good |
| B. Opt-in                                               | poor | good    | good  | good |
| C. Everyone appears, no switch                          | good | good    | poor  | good |

Rejected: B, because a feed with few people in it is a dead row. C, because a member who doesn't want their timing visible would have no way out.

### 3. Wording after the first hour (Q4, refines Q3)

For the first hour the row counts "12s ago", "5 min ago". After that it says "applied today" until midnight Pacific, then the row hides until the next activity. This replaces the earlier idea of "3 hr ago" with a 24-hour cut-off.

| Option                                                                                                  | ux    | correct | risk | cost |
| ------------------------------------------------------------------------------------------------------- | ----- | ------- | ---- | ---- |
| **A. Seconds and minutes for an hour, then "applied today" until midnight Pacific, then hide (chosen)** | good  | good    | good | good |
| B. Same, then "applied yesterday" until the next midnight                                               | good  | good    | good | good |
| C. "3 hr ago" up to 24 hours, then hide                                                                 | mixed | good    | good | good |

Rejected: B, because yesterday's news sits at the top of the page. C, because hours-old relative times read as stale.

## Routine choices

- If one read finds several new applications, the row names the number when it is more than one: "Dana just applied to 5 internships" (Q3 A).
- Relative times use "12s ago", "5 min ago". The "ago" text ticks on the phone between server checks (Q3, Q5).
- The page asks the server for the latest activity every 15 seconds while it is on screen, and stops when it is in the background or the app is closed (Q5 A).
- The row shows applications only. Shared wins (interview, offer) stay hidden, as does the "share it?" prompt (Q6 A).
- Placement (not asked): directly under the "Applications" page title, above "Your tracker". It is one row tall.

## Verified facts

- The app reads a member's sheet only when that member opens the app: `GET /api/internships/me`, which the Applications page calls with `?fresh=1` so it re-reads every time it opens. Home re-reads only when the saved copy is over two minutes old.
- The Applied column is parsed as a whole date (`parseDate` in `backend/src/features/internships/sheet.ts` ignores the time of day), so no time is stored.
- A member's saved applications are replaced in one transaction on each read (`saveRead` in `routes.ts`), so the count before and after a read is known at that point.
- The Wins feed component (`frontend/src/internships/Wins.tsx`) is hidden by `SHOW_WINS` in `LeaderboardPage.tsx`.

## Risks

- **Late appearances.** Rows added on a laptop don't appear until that member opens the app, so the row can lag by hours. "Applied today" only covers members the app has already read that day.
- **Members who never find the switch.** The default is on, so a member can be named without having seen the option.
- **Empty after midnight.** The row is hidden until the next activity, so the page has no feed early in the day.
- **Repeated reads.** A member refreshing the page repeatedly could save repeated activities for the same applications. An activity is only saved when the count goes up, never when it stays the same.
- **First connect.** When a sheet is first connected, the applications already in it must not show up as new activity (the same baseline rule the wins use).
- **Open pages.** A check every 15 seconds multiplies with the number of open pages. It needs to pause when the page is in the background.

## Deferred

- **Shared wins in this row** (interview, offer). Reopen when the Wins feed returns.
- **Live Google change notifications** (Drive watch) for real-time rows. Reopen if the lag between typing and appearing becomes a complaint.
- **Server push** (live connection) instead of checking every 15 seconds. Reopen if the check interval feels slow.
- **Feed on the Home page.** Not asked for.

## Open threads

None. Every question was answered.
