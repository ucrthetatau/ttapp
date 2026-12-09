# Rework: Internships page replaces Announcements; Library becomes Productivity (design)

**Summary.** Two tab changes. (1) The **Announcements** tab is replaced by a **Leaderboard** page (tab label "Leaderboard"; tab icon and route to be chosen at build) where brothers log internship applications privately and compete on stage-based points, with personal streaks and milestones. Announcements is hidden, not deleted (same pattern as Links). Home's announcements card becomes a "Your week" card. (2) The **Library** tab becomes **Productivity**: the existing study-room grid stays, and a gym busy-status card goes on top, reusing the parked `gym-busy-status` branch. The gym pass stays removed. No visual was drawn for this grill.

## Terms

- **Leaderboard page**: the new brothers-only page that takes Announcements' tab. Avoid: Announcements 2, Internships tab.
- **Application**: one internship a member says they applied to, with company, role and a stage. Avoid: job, entry.
- **Stage points**: applied = 1, online assessment = 2, interview = 4, offer = 10. Avoid: score, XP.
- **Productivity page**: the renamed Library page: study rooms plus gym busy card. Avoid: Library page, Gym page.

## Why

In the user's words: a friend had the idea of a leaderboard for internships applied to; the user liked it as a root idea and wants it more elaborate. The Announcements page "hasn't converted well from our old place we send messages", so replacing it is better than keeping it. The Library section should become a productivity page where you can see how busy the gym is and choose to book a library room.

## Locked decisions

### 1. Announcements is hidden, not deleted

| Option                                                                                           | User experience | Technical correctness | Risk  | Cost  |
| ------------------------------------------------------------------------------------------------ | --------------- | --------------------- | ----- | ----- |
| **A. Hide: remove tab, side-menu entry and Home card; redirect old address; keep code and data** | good            | good                  | good  | good  |
| B. Slim version: officers send push notice / RSVP-able event from Featured                       | good            | mixed                 | mixed | mixed |
| C. Delete code, tables and old posts                                                             | good            | mixed                 | poor  | good  |

**Decision: A.** Rejected: **B**, extra scope on Featured for a need Featured's push already mostly covers; **C**, irreversible and loses RSVP history. Accepted weakness: dead code and tables remain until deleted. Posts, RSVPs, post views and their routes stay in the code.

### 2. Scoring: points by stage, with streaks and milestones

| Option                                                                 | User experience | Technical correctness | Risk  | Cost |
| ---------------------------------------------------------------------- | --------------- | --------------------- | ----- | ---- |
| A. Pure count of applications                                          | mixed           | good                  | mixed | good |
| **B. Points by stage (1 / 2 / 4 / 10), total board plus weekly board** | good            | mixed                 | mixed | good |
| C. Mostly team goal bar, light top-5                                   | good            | good                  | good  | good |

**Decision: B**, with the user's tweak: personal streaks and milestones (see Routine choices). Rejected: **A**, rewards spam; **C**, loses the competitive pull. Accepted weakness: everything is self-reported, so stages can be inflated.

### 3. Visibility: names and points public; company, role and rejections private

| Option                                                                                              | User experience | Technical correctness | Risk | Cost |
| --------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ---- | ---- |
| A. Everything public by name                                                                        | good            | good                  | poor | good |
| **B. Names and points public; company, role, rejections private (officers cannot see them either)** | good            | good                  | good | good |
| C. Opt-in to appear on the board                                                                    | mixed           | mixed                 | good | good |

**Decision: B.** Rejected: **A**, exposes rejections and struggling members; **C**, a thin board. Accepted weakness: nobody can sanity-check a suspicious stage jump. The user noted a future tracker sheet maker could correct that edge by letting a member share a sheet voluntarily (reopen condition).

### 4. Gym busyness: a card on the Productivity page, not on Home

| Option                                                              | User experience | Technical correctness | Risk | Cost  |
| ------------------------------------------------------------------- | --------------- | --------------------- | ---- | ----- |
| **A. Card at top of Productivity above the rooms; no pill on Home** | good            | good                  | good | good  |
| B. Card plus Home pill                                              | good            | mixed                 | good | mixed |
| C. Ship rooms/rename first; gym card later                          | mixed           | good                  | good | good  |

**Decision: A.** Rejected: **B**, clutters Home; **C**, delays the part the user asked for. The card must show the source's numbers plainly and fail soft if the feed changes.

### 5. Home's announcements card becomes "Your week"

| Option                                                                                                   | User experience | Technical correctness | Risk | Cost |
| -------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ---- | ---- |
| **A. "Your week": your points, streak and rank, links to Leaderboard; hidden for Potential New Members** | good            | good                  | good | good |
| B. Remove the card                                                                                       | mixed           | good                  | good | good |
| C. Chapter progress bar only                                                                             | mixed           | good                  | good | good |

**Decision: A.** Rejected: **B**, wastes the prompt to update; **C**, impersonal. Needs a friendly empty state ("log your first one"), not zeros.

### 6. Offers: opt-in celebration

| Option                                                                                                                   | User experience | Technical correctness | Risk | Cost |
| ------------------------------------------------------------------------------------------------------------------------ | --------------- | --------------------- | ---- | ---- |
| **A. Checkbox "Tell the chapter" when marking an Offer: push (names the member, no company) plus a banner on the board** | good            | good                  | good | good |
| B. Automatic push on every offer                                                                                         | mixed           | good                  | poor | good |
| C. No push, feed only                                                                                                    | mixed           | good                  | good | good |

**Decision: A.** Rejected: **B**, overrides member privacy; **C**, loses the moment. Accepted weakness: an extra checkbox, some offers go unannounced.

## Routine choices

- **Streaks (Q4):** weekly streak with a goal each member sets (default 3 applications); the streak counts weeks the goal was met. Milestones (first application, 10 applications, first interview, first offer) show as badges on the member's own view.
- **Names (Q6):** tab labels are "Leaderboard" and "Productivity".
- **Leaderboard audience:** brothers only; Potential New Members keep Home and Productivity (the renamed Library), no Leaderboard tab.

## Verified facts

- The tab bar is `frontend/src/components/TabBar.tsx` (tabs: Dashboard, Announcements `/posts`, Votes, Library `/library`); Potential New Members get only `/` and `/library`.
- Posts carry RSVPs (`rsvps`), "seen by" (`post_views`), push, and a Home card (`frontend/src/dashboard/PostsCard.tsx`); posts schema is in `backend/src/common/db/schema.ts`.
- The study-room page already exists and is merged ([productivity-page-design.md](productivity-page-design.md)).
- The gym busy pill lives on local branch `gym-busy-status` (commit 0f24c95, not pushed); it needs `GYM_SRC_ACCOUNT_KEY` restored to `backend/.env.example` (removed in #208), set locally and on Render; the key comes from DevTools on recreation.ucr.edu/live-counts (goboardapi request). The percent was never verified against a busy daytime reading.

## Risks

- Self-reported stages can be inflated; private details block verification.
- Gym feed is an unofficial public source that can change; percent unverified.
- Hidden Announcements still exists in code/database; redirect must be removed if it returns.
- The weekly board and streaks need a clear week boundary and time zone (not yet decided; pick at build, Pacific time suggested).

## Deferred

- **Tracker sheet maker / import of existing Google Sheets trackers:** reopen after the leaderboard ships; ties to the privacy edge in decision 3 and to the existing dashboard sources table.
- **Data model details** (application fields, week boundary, points table storage): decide at build.

## Open threads

None.
