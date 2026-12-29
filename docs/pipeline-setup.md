# Pipeline setup

One-time steps that need the chapter's accounts. Until they are done, merging works as before: the checks run, Render and Vercel deploy by themselves, and nothing here touches prod.

Do the parts in order. Each one works without the next. Save every password you make in the password manager, and never paste one in chat or in a file.

GitHub steps need the repo owner's account (`ucrthetatau`).

## Part 1: security updates (2 minutes)

GitHub, Settings, Advanced Security: turn on **Dependabot alerts** and **Dependabot security updates**.

## Part 2: backups

1. **A read-only database login.** In the Supabase SQL editor for `ttapp-prod`, put a long random password in place of the capitals and run:

   ```sql
   create role ttapp_backup login password 'PUT-A-LONG-RANDOM-PASSWORD-HERE' bypassrls;
   grant usage on schema public, drizzle to ttapp_backup;
   grant select on all tables in schema public, drizzle to ttapp_backup;
   grant select on all sequences in schema public, drizzle to ttapp_backup;
   alter default privileges in schema public grant select on tables to ttapp_backup;
   alter default privileges in schema public grant select on sequences to ttapp_backup;
   ```

   Use letters and numbers only in the password, so it needs no escaping in an address.

2. **Drive access.** Turn on the Google Drive API in the chapter's Google Cloud project if it isn't already. With `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` in `backend/.env`, run this and sign in as the chapter Gmail:

   ```sh
   npm.cmd run google:authorize -w backend -- --backups
   ```

   On a Mac, use `npm` in place of `npm.cmd`. On Windows, plain `npm` in PowerShell drops `--backups` and gives a token for the whole Drive. The right one is printed under "Save this in GitHub as BACKUP_DRIVE_REFRESH_TOKEN".

   In Google Cloud, the OAuth consent screen must say **In production**. If it says Testing, the token stops working after 7 days.

3. **A passphrase:** at least 20 random characters. The maintainer keeps it, never in the chapter's Google account, because the backups are there. **If it is lost, every backup is useless.** Anyone who has it can read how each person voted.

4. **GitHub, Settings, Environments, New environment: `backup`.** Under "Deployment branches and tags", allow only `main`. Add these environment secrets:

   | Secret                                                 | Value                                                                                                                                                 |
   | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `BACKUP_DATABASE_URL`                                  | The **session pooler** address of `ttapp-prod`, with the user `ttapp_backup.[project-ref]` in place of `postgres.[project-ref]`, and the new password |
   | `BACKUP_PASSPHRASE`                                    | From step 3                                                                                                                                           |
   | `BACKUP_DRIVE_REFRESH_TOKEN`                           | From step 2                                                                                                                                           |
   | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | Same as on Render                                                                                                                                     |

5. **Turn it on:** Settings, Secrets and variables, Actions, Variables: add `BACKUPS` = `on`.
6. **Try it:** Actions, Backup, Run workflow. It should go green, and a file should appear in the chapter's Drive. Then restore that file to your own computer ([Undo a release](undo-a-release.md), "Get data back"). It isn't a backup until that has worked once.
7. **Tell members.** Add this to `PRIVACY.md`, under "Where it is stored":

   > An encrypted copy of the database is saved to the chapter's private Google Drive every week and before some updates, and deleted after about 90 days. If your data is deleted from the app, it stays in those copies until they are deleted.

## Part 3: alerts

1. Make a free [Healthchecks.io](https://healthchecks.io) account with the chapter Gmail. Under Integrations, add email alerts to the chapter Gmail and to the maintainer.
2. Make three checks, and save each ping address in GitHub:

   | Check      | Period, grace     | Save the address as                                                        |
   | ---------- | ----------------- | -------------------------------------------------------------------------- |
   | Daily jobs | 1 day, 12 hours   | Repository secret `JOBS_PING_URL`                                          |
   | Backup     | 1 week, 1 day     | Secret `BACKUP_PING_URL` in the `backup` environment                       |
   | Release    | 365 days, 30 days | Secret `RELEASE_PING_URL` in the `production` environment (made in part 4) |

   These also notice silence, such as GitHub switching off the schedules after 60 quiet days.

3. Make a free [UptimeRobot](https://uptimerobot.com) account and watch `https://thetatauucr.vercel.app` and `https://ttapp-dheg.onrender.com/api/health`, with alerts to the same two addresses.

## Part 4: releases

**Only after part 2 has worked.** Pick a quiet day.

1. **Environment `production`:** allow only `main`. Secrets:

   | Secret                   | Value                                                                          |
   | ------------------------ | ------------------------------------------------------------------------------ |
   | `RENDER_DEPLOY_HOOK_URL` | Render, the service, Settings, Deploy Hook                                     |
   | `VERCEL_TOKEN`           | Vercel, Account Settings, Tokens. Note when it expires in the password manager |
   | `RELEASE_PING_URL`       | From part 3                                                                    |

2. **Environment `production-database`:** allow only `main`. Turn on **Required reviewers** and add the maintainer. Leave "Prevent self-review" off while there is only one. Secret: `PROD_DATABASE_URL`, the same session pooler address Render uses as `DATABASE_URL`.
3. **Repository variables:** `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`. They are the Team ID and Project ID in Vercel's settings, and aren't secret.
4. **Stop the automatic deploys.** Render: the service, Settings, Auto-Deploy, Off. Vercel: in a pull request, add this to `vercel.json`. Previews keep working.

   ```json
   "git": { "deploymentEnabled": { "main": false } }
   ```

5. **Turn it on:** add the variable `RELEASES` = `on`, then merge that pull request. Its release is the first real one. The live backend can already report its version, so it shouldn't ask for Approve.
6. **Rehearse** two more: one with a harmless migration, where you click Approve, and one where you click Reject and check that the app still runs.

**To go back** to how it was: delete the `RELEASES` variable, turn Render's Auto-Deploy on, and remove the `git` part of `vercel.json`.
