# CI/CD pipeline and handover: design

Decided 2026-12-28. This records the decisions and the reasons; "today" means before the work started. For how things work now, see [Ship a change](ship-a-change.md) and [Pipeline setup](pipeline-setup.md).

Theta Tau Hub has basic automatic checks and automatic deploys, but no tests, no backups, no confirmation that a deploy worked, and prod database changes that depend on someone remembering the right order. This design adds automated tests, encrypted backups, and a release that always goes database, backend, website, pausing for a person's approval when the database changes. It also adds the guides and alerts a new maintainer needs. The work is four tickets, in order: checks, backups, releases, handover.

## Terms

- **Migration:** a file in `backend/drizzle/` that changes the database's tables. Avoid: schema push.
- **Release:** everything after a merge to `main`: update the prod database, deploy the backend and website, confirm they work. Avoid: build.
- **Maintainer:** whoever looks after the app next and is allowed to approve a release. Avoid: admin (that is a role inside the app).
- **Approve:** a person clicking a button on GitHub that lets a paused release change the prod database. Avoid: review (that is reading a pull request before merge).

## Why

The goal, in Charles's words: "we should make a polished one for the people after me who take this on and maintain it."

The app currently depends on one person. The next maintainer is expected to be someone who codes; there is one person in mind, not confirmed. Until they join, Charles must be able to run everything alone. The guides are written for a student who knows some JavaScript but has never seen this project.

### What exists today

| Step             | Today                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| Checks           | `.github/workflows/check.yml` runs formatting, lint and types on every push and pull request    |
| Merging          | `main` is protected; the `check` job must pass                                                  |
| Website          | Vercel publishes on every merge and makes a preview for each pull request                       |
| Backend          | Render deploys separately; GitHub has no record of the result                                   |
| Database changes | Run by hand on `ttapp-prod` before merging the code that needs them                             |
| Daily job        | `.github/workflows/jobs.yml` keeps the database active and deletes expired sessions             |
| Tests, alerts    | None                                                                                            |
| Backups          | None set up in this repo                                                                        |
| Setup guide      | `HANDOVER.md` covers running the app; there is no main README or guide to making a first change |

## Locked decisions

### 1. GitHub runs prod migrations after a person clicks Approve

When a merge to `main` contains a new migration, the release pauses. A maintainer reads the change on GitHub and clicks **Approve and deploy**. Only then does GitHub migrate `ttapp-prod` and carry on. Releases without a migration do not pause.

- Charles is the approver for now and can approve his own changes. A new maintainer is added to the list later; one approval is enough.
- Rejecting or ignoring the request leaves the prod database, backend and website as they are.
- The prod connection string is stored as a secret on a GitHub environment restricted to `main`, not as a general repo secret.
- A backup must succeed before the migration runs (decision 3).

| Option                                               | User experience | Technical correctness | Risk      | Cost     |
| ---------------------------------------------------- | --------------- | --------------------- | --------- | -------- |
| **GitHub runs it after a person clicks Approve**     | **good**        | **good**              | **mixed** | **good** |
| GitHub runs it with no approval                      | good            | good                  | poor      | good     |
| By hand, with a check that warns when prod is behind | poor            | mixed                 | mixed     | good     |

- **No approval** lost because a bad migration would reach real member data with nobody looking.
- **By hand** lost because it relies on memory, the main handover risk.

The accepted trade-off is risk: the prod password lives in GitHub, so a compromised maintainer account could reach the database.

**The repo stays public.** Making it private was considered. On the free plans that would remove the Approve step and enforced checks, and Vercel would deploy only commits by its account owner.

### 2. The website is published last

A release goes database, backend, website. GitHub publishes the website only after confirming the new backend is live. Vercel's automatic publishing of `main` is turned off; pull request previews stay.

Without this, the website would go live at merge while the backend waited for approval, leaving members on a new website with an old backend.

| Option                                                 | User experience | Technical correctness | Risk      | Cost     |
| ------------------------------------------------------ | --------------- | --------------------- | --------- | -------- |
| **GitHub publishes the website last**                  | **good**        | **good**              | **mixed** | **good** |
| Vercel stays automatic; guide says merge backend first | mixed           | mixed                 | mixed     | good     |

- **Vercel stays automatic** lost because it depends on maintainers splitting and ordering merges correctly. It is the fallback if Vercel's free plan prevents the chosen setup.

The accepted trade-off is risk: GitHub needs a Vercel access token, which can expire, and a failed backend deploy also holds back the website. Test this setup before relying on it.

Migrations still need care. The old backend runs against the new tables for a short time, so add first and remove later: a column is dropped only in a release after the code has stopped using it.

### 3. Prod is backed up automatically, encrypted, to the chapter's Google Drive

A backup runs weekly and before every migration. If the one before a migration fails, the release stops.

- Encrypt before upload. The key is kept in the chapter's password manager; without it the backups are useless.
- Never store a backup in the public repo or as a GitHub Actions artifact.
- Delete old copies on a schedule. The retention period is still to be set (see Open threads).
- Add backups to `PRIVACY.md`, including that an erased member remains in old copies until those are deleted.
- Do one practice restore onto a throwaway database, never prod, and write down the steps.

| Option                                                   | User experience | Technical correctness | Risk      | Cost     |
| -------------------------------------------------------- | --------------- | --------------------- | --------- | -------- |
| **Automatic: weekly and before every migration**         | **good**        | **good**              | **mixed** | **good** |
| By hand, before a migration that changes or deletes data | poor            | mixed                 | mixed     | good     |
| No backups                                               | good            | poor                  | poor      | good     |

- **By hand** lost because it relies on memory and does not cover accidents outside a release.
- **No backups** lost because one bad change could permanently lose members, votes and announcements.

The accepted trade-off is risk: private data, including individual votes, exists outside the database. In the app only the president role can see individual votes, so access to the backup key must be limited accordingly.

## Routine choices

- **Tests:** cover permissions (including vote privacy and Potential New Members), votes (majority, ties, abstainers, closing early), sign-in and sessions (non-members refused, expired sessions rejected), and migrations plus backend startup on an empty database. No browser tests of screens: they would break with every design change. Someone still looks at the Vercel preview.
- **Code review:** not required until a second coder joins, because GitHub does not let people approve their own pull requests. Turning it on is a handover step.
- **Alerts:** email the chapter Gmail and Charles's own email for an outage, a failed release, a failed backup or a failed daily job. The handover checklist replaces Charles's address with the new maintainer's.
- **Package updates:** Dependabot opens security fixes right away and one grouped pull request a month for everything else.
- **Failed release:** stop, alert, and a person follows a short undo guide with the exact steps on Render and Vercel. No automatic rollback, because old code is easy to restore but table changes are not.
- **Account access:** Charles and at least one other officer can sign in to all the chapter's accounts, including two-step codes. Check each login before the backups ticket starts.
- **GitHub organization:** move the repo from the personal account `ucrthetatau` when the new person agrees to join, before they start making changes. Charles asked to be reminded.
- **Build order:** checks, backups, releases, handover.

## The four tickets

### 1. Checks

Needs no account access.

- [ ] Fix the three vulnerable packages (`body-parser`, `qs`, `react-router`).
- [ ] Add a test runner and an `npm test` command.
- [ ] Write the tests listed under Routine choices, using a throwaway Postgres database in CI and never `ttapp-dev` or `ttapp-prod`.
- [ ] In CI, run every migration on the empty database, start the backend and call `GET /api/health`.
- [ ] In CI, fail if `schema.ts` changed without a matching migration.
- [ ] In CI, build the website.
- [ ] Stop checks running twice for each pull request.
- [ ] Keep the required job named `check`, or update branch protection to match, so merges are not blocked.
- [ ] Add the Dependabot settings.

### 2. Backups

Needs the chapter's Supabase, Google and GitHub logins.

- [ ] Weekly job: dump `ttapp-prod`, encrypt, upload to a private Drive folder, delete old copies.
- [ ] Make the same job callable by the release.
- [ ] Alert on failure.
- [ ] Practice restore, with the steps written down.
- [ ] Update `PRIVACY.md`.

### 3. Releases

Needs the GitHub, Render and Vercel logins. Do not start until backups work.

- [ ] Create the protected GitHub environment with its approver and prod secrets.
- [ ] Turn off automatic deploys of `main` on Render and Vercel.
- [ ] Build the release: checks, detect a migration, Approve, backup, migrate, deploy backend, confirm, publish website, confirm.
- [ ] Make `GET /api/health` report which commit is running, so the release can confirm the right version is live. Allow for Render's free plan taking about a minute to wake.
- [ ] Never run two releases at once.
- [ ] Rehearse one release without a migration, one with a harmless migration, and one that fails.

### 4. Handover

- [ ] `README.md`: what the app is, setup on a new computer, where to find things.
- [ ] "How to ship a change" guide, including the add-first, remove-later rule for migrations.
- [ ] Undo guide for the backend, website and database.
- [ ] Pull request checklist.
- [ ] Outside uptime monitor on the website and `GET /api/health`.
- [ ] Update `HANDOVER.md`: new secrets, where they live, and what breaks without them.
- [ ] "New maintainer joins" checklist, below.

**New maintainer joins**

1. Move the repo to a free GitHub organization, before they start making changes. Keep it public. Reconnect Vercel and Render, set up the secrets and approval settings again, and confirm a deploy works.
2. Make them an owner and an approver.
3. Turn on required pull request reviews.
4. Give them the password manager and two-step codes.
5. Replace Charles's email in the alerts.
6. Have them ship one small change and practise the undo guide while Charles is still available.

## Verified facts

Checked on 2026-12-28:

- `main` is protected and requires the `check` job, for everyone.
- The repo is public and owned by the personal account `ucrthetatau`. `charlesluo06` can push but cannot change settings.
- There are no test files, no Dependabot settings and no main README. The only GitHub secret is `CRON_SECRET`.
- `npm audit --omit=dev` reports three vulnerable packages: `body-parser` (high), `react-router` (high) and `qs` (moderate). All have fixes available. Whether the `react-router` issues affect this app was not checked; they concern server features.
- `GET /api/health` answers 200 without touching the database, and does not say which version is running.
- Approval on private repos is not available on GitHub's Free, Pro or Team plans: [GitHub docs](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).
- Protected branches on private repos need a paid plan: [GitHub docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
- Vercel's free plan does not support collaboration on private repos: [Vercel docs](https://vercel.com/docs/deployments/troubleshoot-project-collaboration).

Believed but not checked; confirm during the relevant ticket:

- Supabase's free plan has no automatic backups that can be restored.
- Render's and Vercel's automatic deploys can be replaced by GitHub on their free plans.
- Render keeps the old backend running when a new deploy fails to start.

## Risks

- **Prod secrets in GitHub.** Restrict them to releases from `main`, keep the approver list short, and require two-step sign-in on maintainers' accounts.
- **Backups leak or cannot be opened.** Encrypt them, limit who has the key, and prove a restore works.
- **Scheduled GitHub jobs stop.** GitHub can turn them off after 60 days without repo activity. This already affects the daily job and would affect weekly backups.
- **Tokens expire.** List every token, its expiry and how to renew it in `HANDOVER.md`.
- **Moving to an organization later** means setting up secrets and approvals twice, and deploys may stop until Vercel and Render are reconnected.
- **No second reviewer yet.** Until someone joins, only the tests and Charles's own reading catch mistakes.
- **Passing checks do not prove a screen looks right.** Look at the preview.

## Settled while building

- **The weekly backup uses its own read-only database login.** It runs without an approval, so giving it the full prod password would have bypassed the Approve step.
- **Its Google permission only reaches files it made itself,** not the rest of the chapter's Drive.
- **Every backup is test-restored** on a throwaway database before it is uploaded.
- **The backup runs just before Approve, not after.** If a release waits more than a day, run it again for a fresh one.
- **Whether a release changes the database** is worked out by comparing it with the version that is live. If that can't be told, it asks for Approve.
- **Backups are kept for 90 days,** and always at least four. This is a default Charles has not confirmed.
- **Alerts** come from Healthchecks.io (jobs, backups, releases) and UptimeRobot (outages), both free, so no email password is stored in GitHub.
- **Both halves start switched off** (`BACKUPS` and `RELEASES`), so merging this changes nothing on prod.

## Deferred

No questions were deferred. The organization move and required reviews are decided, and wait for the new maintainer to join.

## Open threads

- Who may hold the backup key, given that backups contain individual votes. Decide before turning backups on.
