# Ship a change

From an idea to members' phones. For setting up your computer, see the [README](../README.md).

> **Is the release pipeline on?** On GitHub, open Settings, Secrets and variables, Actions, Variables. If `RELEASES` is not `on`, two things differ: Render and Vercel deploy by themselves after a merge, and **you must run migrations on prod by hand before merging** ([HANDOVER.md](../HANDOVER.md), "Changing the database").

## The steps

1. **Make a branch.** Nobody can push straight to `main`.

   ```sh
   git switch main && git pull
   git switch -c fix-typo-on-home
   ```

2. **Make the change** and try it at http://localhost:5173.
3. **Check it:** `npm run format`, then `npm run check` and `npm test`.
4. **Push and open a pull request.** Fill in the checklist.
5. **Wait for two things on the pull request:** the `check` turns green, and Vercel posts a preview link. The preview is the new website with the **live** backend and data, so look, but be careful what you press. Google sign-in may not work there.
6. **Merge** ("Squash and merge"). The release starts by itself.
7. **Watch it finish** in the repo's Actions tab, under Release. It is done when every step is green.

## What a release does

1. Runs the checks again.
2. Compares the new version with the one that is live. If the database changes, it takes a backup and **waits for you to click Approve**.
3. Deploys the backend and waits until the new version answers.
4. Publishes the website.

If a step fails, everything after it is stopped and an alert email goes out. Go to [Undo a release](undo-a-release.md).

### Approving a database change

Open the waiting release, click **Review deployments**, tick `production-database`, and **Approve and deploy**. Before you do, open the new `.sql` file in `backend/drizzle/` and ask:

- Does it `DROP` or rename anything? Is the live backend still using it? See the next section.
- Does it change or delete existing rows? Is that what you meant?
- Was the backup taken in the last day? If it has been waiting longer, cancel the release and run it again.

Not sure? Reject it. The database, backend and website stay as they were.

## Changing the database

1. Edit `backend/src/common/db/schema.ts`. Keep `.enableRLS()` on every new table.
2. Run `npm run db:generate -w backend`. It writes a new file in `backend/drizzle/`. Read it, and commit it with your change.
3. Apply it to `ttapp-dev`: `npm run db:migrate -w backend` (your `backend/.env` must point at dev).

Never edit a migration that is already on `main`. Make a new one.

**Add first, remove later.** For a few minutes in every release, the old backend runs on the new tables, so a migration must not break the version that is live:

- **Adding** a table or an optional column is safe.
- **Removing** takes two releases: first ship code that stops using the column, then ship the migration that drops it.
- **Renaming** is adding the new one, moving the code over, then removing the old one.

## When a check fails

Open the red step to see the message.

| Step                                              | What it means and what to do                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Formatting, lint and types                        | Run `npm run format`, then `npm run check`, and fix what it lists.                                                     |
| Tests                                             | A rule changed. The test's name says which. Decide whether your change or the test is wrong; don't just edit the test. |
| Every database change has a migration             | You changed `schema.ts`. Run `npm run db:generate -w backend` and commit the new file.                                 |
| The backend starts on a freshly migrated database | A migration doesn't run from scratch, or the backend crashes at startup.                                               |
| The website builds                                | Run `npm run build -w frontend` to see it on your computer.                                                            |

**Added a route?** A test walks every route and fails if one doesn't require a login, or is open to Potential New Members. If that is what you want, add it to the list at the top of `backend/test/permissions.test.ts`.

## Package updates

Dependabot opens these pull requests by itself: one a month for routine updates, and security fixes as they come. If the check is green, open the preview, look around and merge.
