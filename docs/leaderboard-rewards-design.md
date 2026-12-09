# Leaderboard rewards: rings, badges and past wins (design)

**Summary.** To make applying to more internships rewarding, the Leaderboard gets gold, silver and bronze rings around the profile pictures of each week's top three, public badges (the existing milestone icons plus a few rarer ones), and a count of past gold, silver and bronze weeks worked out from the saved dates. Rings reset every Monday, need at least 1 application, and only appear on the leaderboard and the Wins feed. A Monday push tells the three winners. A row only counts at all if its Company cell has something typed in. Nothing here is built yet; this document is the plan.

## Terms

- **Ring**: a gold, silver or bronze circle drawn around a member's profile picture for the week's top three places. Avoid: medal, frame.
- **Badge**: a permanent, public icon a member earns once for a personal accomplishment, shown next to their name. Avoid: milestone (the private version that exists today), achievement.

## Why

"I want to make it rewarding for ppl to want to apply to more internships. An idea I have is making gold, silver, and bronze rings around the member's profile pics according to which place they are in. Any other ideas? Maybe badges, but it'd have to be good."

The gap noted while planning: rings alone reward only the top three, so most members would never earn one. Badges and the past-wins count give everyone else something to build.

## Locked decisions

### 1. Rings follow this week's top three (Q1)

Gold, silver and bronze go to first, second and third on **this week's** board (Monday to Sunday, Pacific time). They reset every Monday. Ties share the same ring.

| Option                                                    | ux    | correct | risk  | cost  |
| --------------------------------------------------------- | ----- | ------- | ----- | ----- |
| **A. This week's top three, reset every Monday (chosen)** | good  | good    | good  | good  |
| B. All-time top three                                     | poor  | good    | mixed | good  |
| C. A semester or season with a winners list               | mixed | mixed   | mixed | mixed |

Rejected: B, because the same people wear the rings for months and a new member can never catch up. C, because it needs season dates and a winners list, which is more to build and keep going for a small chapter.

### 2. A row only counts if its Company is typed (Q3, Q4)

A ring needs at least 1 application that week, and only rows with a company typed in count. The app only checks that the Company cell is not empty. It does not read or save the text. The rule applies to **every** count (board ranks, streaks, badges and rings), so a member never sees one number on their card and another deciding their ring. A row with no company is left out and listed under "rows were left out" with the reason "No company typed".

| Option (Q3: how to stop fake rows)                        | ux    | correct | risk  | cost  |
| --------------------------------------------------------- | ----- | ------- | ----- | ----- |
| A. A minimum of 3 applications for a ring                 | good  | good    | mixed | good  |
| B. Trust, no minimum                                      | mixed | mixed   | poor  | good  |
| **C. Only count rows that have a company typed (chosen)** | good  | mixed   | mixed | mixed |

The recommendation for Q3 was A. The user chose C, which stops more fake rows (typing fifty blank rows no longer works) at the cost of reading one more column. The minimum is 1 application (changed from 3 on 2026-12-09 at the user's request), as part of the ring rule above.

| Option (Q4: scope of the company rule)        | ux   | correct | risk  | cost  |
| --------------------------------------------- | ---- | ------- | ----- | ----- |
| **A. Every count (chosen)**                   | good | good    | good  | good  |
| B. Rings only, so two different numbers exist | poor | poor    | mixed | mixed |

Rejected: Q3 A as the only rule (a faker can still type fifty blank rows), Q3 B (no protection once rings exist), Q4 B (a member could see one number on their card and a different one deciding their ring).

**Impact to handle when building:** today the app reads only the four date columns (`SHEET_HEADERS` in `shared/src/internships.ts`). It will also have to find the Company column by its title. Members who have been logging dates without a company will see rows drop out the day this ships, so the left-out note must say exactly why and how to fix it.

### 3. Badges show as the one or two rarest, tap for all (Q5)

Badges are public: the milestone icons (first application, 10, 25, first assessment, interview, offer, 4-week streak) plus a few rarer ones (50 applications, an 8-week streak, a first offer). The board shows the rarest one or two next to the name. Tapping a row shows all of them. "Rarest" needs a fixed order of badges, kept as a short list in code.

| Option                                                              | ux    | correct | risk | cost |
| ------------------------------------------------------------------- | ----- | ------- | ---- | ---- |
| **A. The one or two rarest next to the name, tap for all (chosen)** | good  | good    | good | good |
| B. Every badge as a row of small icons                              | mixed | good    | good | good |
| C. No badges on board rows, only on your own card and when tapped   | mixed | good    | good | good |

Rejected: B (ten icons on every row is noise, and common badges stop meaning anything), C (it hides the part that makes badges feel like a flex).

### 4. Past ring wins count (Q6)

A small count of gold, silver and bronze weeks (for example "3 gold weeks") shows on a member's card and as badges. The count is worked out from the saved application dates for any past week, with no new table.

| Option                                                   | ux    | correct | risk  | cost  |
| -------------------------------------------------------- | ----- | ------- | ----- | ----- |
| **A. Show gold, silver and bronze week counts (chosen)** | good  | mixed   | mixed | mixed |
| B. Rings are current-week only, nothing kept             | mixed | good    | good  | good  |

Rejected: B, because a ring would vanish after seven days and a good week would be worth very little.

Known weakness: the count is recomputed from today's saved dates. If a member edits an old date, disconnects, or leaves the chapter, past results shift. The first week the minimum rule and company rule apply has to be fixed in code so nobody's earlier history changes.

### 5. Rings show on the leaderboard and the Wins feed only (Q7)

| Option                                             | ux    | correct | risk  | cost  |
| -------------------------------------------------- | ----- | ------- | ----- | ----- |
| **A. Leaderboard and the Wins feed only (chosen)** | good  | good    | good  | good  |
| B. Everywhere a profile picture appears            | mixed | mixed   | mixed | mixed |
| C. Leaderboard, Wins and the members page          | good  | good    | good  | good  |

Rejected: B (an unexplained colour around a face in posts and Seen-by, and the board's data would have to load on every screen with an avatar), C (nothing wrong with it, but narrower is easier to ship and widen later). The `Avatar` component (`frontend/src/components/Avatar.tsx`) takes a ring prop, so widening later is small. The Wins feed is hidden for now (`SHOW_WINS` in `LeaderboardPage.tsx`), so in practice rings show on the board until it returns.

### 6. A Monday push to the three winners (Q8)

A personal push to each of the week's top three, for example "You took gold last week with 7 applications."

| Option                                              | ux    | correct | risk  | cost  |
| --------------------------------------------------- | ----- | ------- | ----- | ----- |
| **A. Monday push to the top three only (chosen)**   | good  | good    | good  | good  |
| B. Also push the whole chapter with the three names | mixed | good    | mixed | mixed |
| C. No notifications                                 | poor  | good    | good  | good  |

Rejected: B (turns into weekly noise and can make everyone else feel behind), C (the payoff of the whole feature is the winner being told).

This needs something to run when Monday starts (Pacific time). The old weekly reminder job was dropped, so the safe approach is to send on the first request after Monday begins and record that the week was announced, instead of relying on a timer that may not fire if the host is asleep.

## Routine choices

- Badges only, among the extras (Q2). The chapter goal, cheers on wins and "most improved" were offered and **not** chosen. Cheers and most-improved are the first things to add if the middle of the board still feels left out.
- Ties share the same ring.
- Weeks run Monday to Sunday, Pacific time, as the board already does.
- A member with zero applications never gets a ring.

## Verified facts

- The app reads only date columns today. `SHEET_HEADERS` has Applied, Online Assessment, Interview and Offer, and the sheet parser never reads Company or Role.
- Profile pictures render through `Avatar` in five places: `pages/LeaderboardPage.tsx`, `internships/Wins.tsx`, `pages/MembersPage.tsx`, `posts/PostCard.tsx`, `posts/SeenBy.tsx` (plus `dashboard/PostsCard.tsx`).
- The board's two tabs ("Applied this week", "Applied all time") and tie sharing already exist, so the rings can reuse the weekly rank.
- Milestone icons already exist in `frontend/src/internships/Milestones.tsx` and are private to the member today.

## Risks

- **Fake rows.** The company rule and the minimum stop casual cheating but not a determined member. The chapter is small, so social pressure does the rest.
- **History shifts.** Past ring counts come from today's saved dates, so edits and departures change them unless a start week is fixed.
- **Members dropping off.** Rows with no company vanish from the totals when the company rule ships. The "left out" note must be clear, and the template's auto-fill script does not fill Company.
- **Push timing.** A host that is asleep on Monday morning could send the winners' push late. Sending on the first request after Monday starts avoids a missed push.
- **Feeling left out.** Only three people win rings each week. Badges and past-win counts are the answer, and cheers or most-improved are the next step if it isn't enough.

## Deferred

- **Chapter goal** (everyone's applications add up to one shared bar). Reopen if the chapter wants a team goal.
- **Cheers** (tap to congratulate a win). Reopen when the Wins feed comes back.
- **Most improved ribbon.** Reopen if the middle of the board still feels left out.
- **Rings on the members page, posts and Seen-by.** Reopen after the board version has been used for a few weeks.

## Open threads

None. Every question was answered.
