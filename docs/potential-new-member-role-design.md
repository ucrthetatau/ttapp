# Potential New Member role: design

A new role, **Potential New Member** (`pnm`), for people added to the app who are not yet fully initiated. It is its own separate role with a limited view of the app. `member` is unchanged for brothers, and a Potential New Member never holds `member`, so they get none of the brother actions. They see a trimmed Home (a PNM events calendar and the gym pass button) and the Library, and nothing else. Officers add them and an officer initiates them into brotherhood with one button. Dashboard calendars get an audience setting so the PNM calendar is shown only to them.

## Terms

- **Potential New Member**: a person added to the app who is not yet fully initiated; holds the `pnm` role and sees only what is listed below. Avoid: pledge, guest, prospect.
- **Brother**: a fully initiated member, today's default `member` role with all member actions. Avoid: full member.

## Why

"I want to add new members to the app but they are not fully initiated into the fraternity, they should be a new role called 'Potential New Member' and not have access to anything a brother should only have access to."

## Locked decisions

### 1. `pnm` is its own separate role, not a kind of `member` (Q1)

Today `loadRoles` in `backend/src/common/auth.ts` gives everyone `["member", ...granted]`, and every brother action sits in `memberActions` in `backend/src/common/permissions.ts`. `member` and its action list stay as they are. A person holding `pnm` gets `["pnm"]` only (the automatic `member` is not added for them), and `pnm` has its own short list of allowed actions. The default is no access: a brother feature added later goes into `memberActions` and a Potential New Member never gets it unless someone adds it to the `pnm` list.

| Option                                                        | ux   | correct | risk  | cost |
| ------------------------------------------------------------- | ---- | ------- | ----- | ---- |
| **A. Fifth, separate role `pnm` that never carries `member`** | good | good    | good  | good |
| B. Role that stacks on `member` with deny rules               | good | poor    | poor  | good |
| C. Yes/no flag on the member row, checked per route           | good | mixed   | mixed | good |

Rejected: B, because every new brother feature leaks to Potential New Members until someone remembers a deny rule. C, because the check gets scattered across routes and sidesteps the permission map.

### 2. How someone becomes a brother (Q4)

Officers (`members.manage`) add people as Potential New Members. An officer taps an **Initiate** button on the person's row, which removes the `pnm` role so they become a normal brother and keep their account, sign-in and history. Initiating asks for confirmation first, because any officer can now grant full brother access, which only admins could before.

| Option                                    | ux    | correct | risk  | cost |
| ----------------------------------------- | ----- | ------- | ----- | ---- |
| **A. Officer adds and officer initiates** | good  | good    | mixed | good |
| B. Officer adds, only admin initiates     | mixed | good    | good  | good |

Rejected: B, because initiation is a routine chapter event and should not wait on an admin.

### 3. Dashboard calendars get an audience (Q6)

Each calendar in `dashboard_sources` (kind `calendar`) gets an audience: **Brothers** (the default, so existing calendars and what brothers see do not change), **Potential New Members**, or **Everyone**. Same list and same 10-calendar limit. Officers set the audience on the dashboard setup page. The PNM Google Calendar already exists; they paste it in like any other.

| Option                                | ux    | correct | risk | cost |
| ------------------------------------- | ----- | ------- | ---- | ---- |
| **A. Audience dropdown per calendar** | good  | good    | good | good |
| B. Separate PNM calendar section      | mixed | mixed   | good | good |

Rejected: B, because it duplicates the setup UI and its own limit for no gain.

## Routine choices

- **What a Potential New Member can use (Q2):** the Library and the gym pass, plus the PNM events calendar from Q3 and Q6. The page recorded only the gym pass (E); the user's note said "def the library and gym pass", so study rooms (D) are included. The user did not tick D on the page, so confirm this at build time. Not included: posts and RSVP, the Featured row, dues and standing, and Votes (brother-only by the bylaws).
- **PNM events calendar (Q3):** built now, because the PNM Google Calendar already exists. The brother Home calendar is never shown to them.
- **What they see on opening the app (Q5):** a very limited Home with only the PNM calendar and the gym pass button (no dues, standing, Featured or posts), plus the Library tab in the nav bar. Every other tab and address is hidden or redirects; the backend still refuses anything not on their list.

## Verified facts

- `backend/src/common/permissions.ts` maps each role to a list of actions; `can()` stacks roles. Admin and officer lists are separate from `memberActions`.
- `backend/src/common/auth.ts` `loadRoles` adds `member` for everyone, then the roles from `member_roles`. The roles table is seeded with four rows in `backend/drizzle/0001_seed_roles.sql`; the `Role` type in `shared/src/index.ts` has the same four.
- `backend/src/common/voters.ts` `memberCanAnswerVotes` decides who can vote and who gets vote pushes; it checks `removed_at`, `can_vote` and the president role, not `member`.
- `dashboard_sources` allows `calendar`, `dues` and `requirements` kinds, up to 10 calendars, all shown to everyone today.
- `frontend/src/App.tsx` already has a mode (`VOTING_ONLY`) that redirects screens to Votes, a pattern to reuse for redirecting Potential New Members.

## Risks

- A Potential New Member counted as a voter or sent dues or vote reminders by mistake. `memberCanAnswerVotes`, the push helper and the dues reminder job must exclude `pnm`; add tests.
- Anything that assumes everyone has `member` (frontend role checks, `Role` type, the roles seed) breaks or lets them through if missed. This needs a migration that adds the `pnm` row to the roles table.
- Initiate gives any officer a power only admins held; the confirmation is the only guard.
- Dashboard setup endpoints and the Home data must filter calendars by the viewer's audience on the server, not only in the app.

## Deferred

Nothing deferred.

## Open threads

- Q2: study rooms are included on the strength of a note, not a ticked option; confirm.
