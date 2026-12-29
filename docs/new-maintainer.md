# New maintainer

For the person leaving and the person taking over. Do it together, while both are around.

## When someone says yes, before they start making changes

1. **Move the repo to a GitHub organization** (free), so each maintainer uses their own GitHub account instead of sharing `ucrthetatau`.
   - Create the organization, then repo Settings, Danger Zone, Transfer.
   - **Keep the repo public.** On the free plans, a private one loses the Approve step and the merge rules, and Vercel stops deploying it.
   - Reconnect Vercel and Render to the repo's new address.
   - Go through [Pipeline setup](pipeline-setup.md) again and confirm that every secret, variable, environment and rule is still there.
   - Update the address in the README, then ship a small change to prove it all works.
2. **Give them access:** owner of the organization, and an approver on the `production-database` environment.
3. **Require reviews:** Settings, Branches, the rule for `main`, require 1 approval. Now each of you checks the other's work.
4. **Share the password manager,** including two-step sign-in codes. Check that they can sign in to GitHub, Vercel, Render, Supabase, Google Cloud, the chapter Gmail, Healthchecks.io and UptimeRobot by themselves.
5. **Move the alerts:** in Healthchecks.io and UptimeRobot, replace the old maintainer's email with theirs. Keep the chapter Gmail.
6. **Make them an admin** in the app.

## Practise together

- [ ] They set the app up from the [README](../README.md) alone. Fix whatever confused them.
- [ ] They ship one small change, start to finish.
- [ ] They ship one harmless database change and approve it.
- [ ] They undo a release on purpose ([Undo a release](undo-a-release.md)).
- [ ] They restore a backup to their own computer.

## When the old maintainer leaves

- [ ] Remove them from the organization, the approvers and the alerts.
- [ ] Change the passwords they knew, starting with the chapter Gmail and the prod database. HANDOVER.md, "Pipeline keys", lists where each one is used.
- [ ] At least two people in the chapter can still sign in to everything.

## Every few months

- [ ] The last weekly backup is in the Drive folder.
- [ ] Restore one to your own computer.
- [ ] No token is about to expire (HANDOVER.md, "Pipeline keys").
