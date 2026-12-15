# Leaderboard UI rework: applications count instead of points (design)

**Summary.** Before the Leaderboard is pushed, the points system is removed. The board ranks members by **jobs applied** (the number of rows with an Applied date in their sheet), every number says "applied", and the user's own row reads "You". Online assessment, interview and offer dates stay in the sheet as a **private pipeline** that only the member sees, with milestones and the weekly streak. The tracker card at the top becomes a slim two-line summary with a Details toggle. A new **Wins** section on the Leaderboard page, between the tracker and the board, shows opt-in acknowledgements of an online assessment, interview or offer (name and stage only, never the company); only offers also send a push. Setup is polished (copy button, ticking checklist, clear "not shared" message) because getting members onto the board is the biggest thing missing. This supersedes the points rules in [rework-announcements-productivity-design.md](rework-announcements-productivity-design.md) and [rework-system-design.md](rework-system-design.md); everything else in those documents (sheet as source of truth, pull on open, privacy of company/role, Monday-to-Sunday Pacific weeks, replace-all sync) still holds. No visual was drawn.

## Terms

- **Jobs applied**: the count of applications, from rows with an Applied date in the member's sheet. The only number the board ranks by. Avoid: points, score.
- **Pipeline**: how far an application got (online assessment, interview, offer). Still dated in the sheet, shown only to the member. Avoid: stages worth points.
- **Win**: an opt-in public acknowledgement that the member got an online assessment, an interview or an offer. Shows a name, the stage and the time. Avoid: announcement (that word belongs to the hidden Announcements page).
- **You**: how the signed-in member's own row is labeled on the board, in place of their name.

## Why

In the user's words: the user should be named "You", the points system should go, and the board should only show the number of jobs applied to. The number to the right of each person must be clearly the number of jobs they applied to. The tracker dashboard at the top is a little too big and takes too much of the screen. Also: add a section where, if someone is interviewing, gets an OA or an offer, the chapter can acknowledge it, and the user was not sure where it would go. The user also asked what the biggest thing they are missing is.

## Locked decisions

### 1. The pipeline stays, privately; points are removed

| Option                                                                                                    | User experience | Technical correctness | Risk  | Cost |
| --------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ----- | ---- |
| **A. Keep stage dates as a private pipeline (counts, milestones, wins); board shows applied counts only** | good            | good                  | good  | good |
| B. Drop the stage columns, pipeline, offer announcement and stage milestones                              | mixed           | good                  | mixed | good |
| C. Show stage counts on the board next to the applied number                                              | mixed           | mixed                 | poor  | good |

**Decision: A.** Rejected: **B**, throws away the offer announcement already built and makes the sheet less useful to the member; **C**, puts pipeline detail on a public board, which the earlier privacy decision ruled out. Accepted weakness: the app reads three date columns that no longer affect ranking, so they can only be validated, not rewarded.

### 2. How the Wins section works

Two linked decisions.

**Where it goes: on the Leaderboard page, between the slim tracker and the board.**

| Option                                                                  | User experience | Technical correctness | Risk | Cost  |
| ----------------------------------------------------------------------- | --------------- | --------------------- | ---- | ----- |
| **A. Leaderboard page, last 7 days, newest first, 'Show more' after 5** | good            | good                  | good | good  |
| B. Its own card on Home                                                 | mixed           | good                  | good | good  |
| C. Home shows the latest win and links to the full feed                 | good            | mixed                 | good | mixed |

**Decision: A.** Rejected: **B**, adds to an already full Home; **C**, kept as a possible follow-up if wins turn out to be the most-read part. Accepted weakness: a brother who never opens the Leaderboard never sees a win (offers still push).

**How a win is created: opt-in each time.**

| Option                                                                                                                                                                   | User experience | Technical correctness | Risk | Cost  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | --------------------- | ---- | ----- |
| **A. When a sheet read finds a new date, the tracker asks "Share it with the chapter?" (Share / Not now). Shared wins appear in the feed; only offers also send a push** | good            | good                  | good | good  |
| B. Every new date is posted automatically                                                                                                                                | mixed           | good                  | poor | good  |
| C. Opt-in as A, plus a Congrats tap with counts                                                                                                                          | good            | mixed                 | good | mixed |

**Decision: A.** Rejected: **B**, overrides member privacy and makes the feed noisy; **C**, adds a reactions table for something nobody asked for yet (deferred). Accepted weakness: an extra prompt, and some wins are never shared. The feed shows a name, the stage and the time, never the company. This generalizes the existing offer announcement (`internship_offer_shouts`) to three stages.

### 3. Setup is polished; the sheet stays the source of truth

| Option                                                                                                                                                                                              | User experience | Technical correctness | Risk  | Cost  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | ----- | ----- |
| **A. Keep the sheet; add a Copy button for the robot address, a three-step checklist that ticks off as each step works, a clear "not shared yet" message, and checklist progress on the Home card** | mixed           | good                  | good  | good  |
| B. Add a no-sheet quick mode (tap "+1 applied"), sheet optional                                                                                                                                     | good            | mixed                 | mixed | mixed |
| C. No code: officers run a setup night                                                                                                                                                              | mixed           | good                  | good  | good  |

**Decision: A**, and C is worth doing alongside it. Rejected: **B**, creates two ways to enter data so counts could disagree, and undoes the decision that the sheet is the source of truth. Reopen B if the board is still nearly empty after a few weeks. Accepted weakness: even polished it is still three steps.

## Routine choices

- **Board number (Q2):** every number carries its unit, "12 applied". The switch reads "Applied this week" and "Applied all time". Ties share a rank.
- **Tracker card (Q3):** a slim summary: "You · 12 applied · #3 · 2-week streak" plus the thin weekly bar. Milestones, weekly goal, pipeline counts, Refresh and sheet settings sit under a "Details" toggle, closed by default.
- **"You":** the member's own row shows "You" instead of their name (decided without asking). The existing "you" tag next to a name is removed.
- **Streak and weekly goal** stay, counted in applications, as before.
- **Points code is removed:** `STAGE_POINTS`, total and weekly points, and the points text. The saved tables are unchanged (they already hold only dates), so no migration is needed for this part; the Wins feed generalizes the offer-announcement table with a stage column (small migration at build).

## Verified facts

- Today's Leaderboard page, board and Home card show points in `frontend/src/pages/LeaderboardPage.tsx` and `frontend/src/internships/YourWeekCard.tsx`; points are computed in `backend/src/features/internships/stats.ts`, with the weights in `shared/src/internships.ts`.
- The app already ignores the Status and Emailed columns of the template; only the four date columns are read.
- Offers already send a push through `pushOfferShout` in `backend/src/common/push.ts`.

## Risks

- **Counts are easy to inflate** and self-reported; with points gone, nothing else limits it except the sheet rules (no future dates, no 300+ rows).
- **Adoption** is the main risk: a board with few people on it is not a leaderboard. The polish helps but does not remove the three steps.
- **The Wins feed generalizes the offer announcement:** a stage already shared must not be shared twice; the build must key it on the member and the stage count, as the offer announcement does now.

## Deferred

- **Congrats reactions** on wins: reopen if members ask to cheer each other.
- **Wins on Home:** reopen if the Leaderboard feed is the most-read part.
- **No-sheet quick mode:** reopen if the board is still nearly empty after a few weeks.

## Open threads

None. The biggest-thing-missing point (adoption) ended as decision 3 above.
