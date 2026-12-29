# Undo a release

Something broke. Stay calm: most problems are fixed by putting the last good version back, which loses no data.

## 1. Find out what is broken

| What you see                                      | Go to                                                                         |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| A release is red, but the app works               | [The release stopped](#the-release-stopped)                                   |
| The app broke right after a release               | [Put the last version back](#put-the-last-version-back)                       |
| Database errors, and nobody released anything     | Is `ttapp-prod` paused in Supabase? Resume it there                           |
| Members, votes or announcements are gone or wrong | [Get data back](#get-data-back)                                               |
| The first page takes a minute, then works         | The backend was asleep. See HANDOVER.md, "Keeping the backend (Render) awake" |

To see which version is live, open https://ttapp-dheg.onrender.com/api/health. `commit` is the version.

## The release stopped

A release stops at the first failure, so what is live depends on the red step.

| Red step                 | What is live                                      | What to do                                                                                                |
| ------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Checks, or Backup        | The old version of everything                     | Read the error and fix it, then **Re-run failed jobs**                                                    |
| Change the live database | The old backend and website                       | Each run is all or nothing, so the tables are normally unchanged. Fix the migration in a new pull request |
| Deploy the backend       | The old website. Backend: check the address above | Read the logs on Render, under Logs                                                                       |
| Publish the website      | The new backend with the old website              | Often an expired Vercel token (HANDOVER.md). Fix it, then **Re-run failed jobs**                          |

## Put the last version back

**Best way: undo it in Git.** Open the merged pull request on GitHub, click **Revert**, and merge the new pull request. The release pipeline puts the old code back. This takes several minutes.

**Fastest way: in the dashboards.** Use it when members are affected right now, then revert in Git too, or the next release brings the problem back.

- **Website:** Vercel, the `ttapp` project, Deployments. Open the last good one's menu and choose **Instant Rollback**.
- **Backend:** Render, the `ttapp` service, Events. Find the last good deploy and choose **Rollback**.

**The database does not go back.** Old code runs fine on newer tables if the "add first, remove later" rule was followed ([Ship a change](ship-a-change.md)). Reverting a pull request that has a migration removes the migration file: put the file back in the revert, and undo the change with a new migration if you need to.

## Get data back

Backups are in the chapter's Google Drive, in **Theta Tau Hub backups (do not share)**: one a week, one before each database change, kept for 90 days. Every one was test-restored when it was made. They hold everything, including how each person voted, so treat them like the votes themselves.

You need the Postgres 17 tools (`psql`, `pg_restore`), `gpg`, and `BACKUP_PASSPHRASE`, which the maintainer has.

**First, always restore to your own computer.** Usually you need a few rows back, not the whole database.

```sh
# 1. Unlock the backup. It asks for the passphrase.
gpg --output backup.dump --decrypt ttapp-prod-2027-01-04T10-23.dump.gpg

# 2. Start an empty database and restore into it.
docker run --name ttapp-restore -e POSTGRES_PASSWORD=postgres -p 5433:5432 -d postgres:17
export COPY=postgresql://postgres:postgres@127.0.0.1:5433/postgres
psql "$COPY" -c 'drop schema public cascade'
pg_restore --dbname "$COPY" --no-owner --no-privileges --exit-on-error backup.dump

# 3. Look around.
psql "$COPY" -c 'select email, removed_at from members'
```

**A few rows are missing:** copy them by hand from there into `ttapp-prod`, using the Supabase SQL editor.

**Everything is lost:** make a new, empty Supabase project and run step 2 against its session pooler address instead of `$COPY`. Then update the addresses and keys listed under "Settings" in HANDOVER.md, and set up the two cron jobs and the backup login again, since they are not in the backup. Keep the old project until the new one works. Don't restore on top of `ttapp-prod`: it erases what is there now.

Everyone has to sign in again afterwards, because backups leave out login sessions.

**When you finish,** delete `backup.dump` and remove the copy: `docker rm -f ttapp-restore`.
