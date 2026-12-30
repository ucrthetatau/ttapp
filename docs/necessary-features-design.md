# Which ttapp features are actually worth adding (design)

**Summary.** The question was whether any feature would make members use the app more or get more from it, without adding anything unnecessary. The answer is **one feature: a "Pay with Cash App" button in the dues pop-up**. It opens the treasurer's Cash App with the amount filled in. Attendance check-in was considered and left out. A tapped payment link opens the Cash App app; a tap from the installed ttapp is still to be tested (see Risks). It is being built in issue #241. No visual was drawn.

## Terms

- **Necessary**: fixes a problem a real member or officer already has, not one we imagined. Avoid: nice to have, cool.
- **Active member**: a member whose phone used the app in the last 7 days. Avoid: user, engagement.
- **Scribe's sheet**: the Google Sheet where the Scribe records attendance, and which recruitment and the instructors read for their own sheets. Avoid: requirements sheet, dues sheet.
- **Check-in**: a member marking themselves present at an event, instead of the Scribe calling their name. Avoid: RSVP, sign-in.
- **$cashtag**: a person's Cash App name, such as `$example`. Avoid: username, account.

## Why

In the user's words: "Are there any features that would drive members to use the app more or be more beneficial?" and "i dont want to add features that arent necessary".

Of four possible problems, the user picked the two they have seen in the chapter:

- Members who owe dues ask how to pay. The dues pop-up shows the amount and a link to the sheet, but not how to pay.
- Taking attendance is slow, because the Scribe calls out or spots about 50 people one by one.

They did not pick members asking about events, or members no longer opening the app outside of votes.

## Locked decisions

### 1. The rule for adding a feature

| Option                                                                                                                   | User experience | Technical correctness | Risk     | Cost     |
| ------------------------------------------------------------------------------------------------------------------------ | --------------- | --------------------- | -------- | -------- |
| **A. It fixes a problem someone in the chapter really has, and replaces something done by hand or somewhere else today** | **good**        | **good**              | **good** | **good** |
| B. It would make members open the app more often                                                                         | mixed           | mixed                 | mixed    | mixed    |
| C. Nothing new; only fix and finish what is there                                                                        | mixed           | good                  | good     | good     |

**Decision: A.** It is best or tied on every axis. Announcements was built, then hidden because the chapter kept using its old place for messages, and the gym pass was built and removed.

- **B rejected:** a visit should take seconds, so opening the app more is not a goal in itself. It leads to feeds and extra notifications that people mute.
- **C rejected:** it would also block small fixes people ask for.

### 2. Members pay dues through a Cash App button

| Option                                                                                                                                               | User experience | Technical correctness | Risk      | Cost     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------- | --------- | -------- |
| A. Officers type a "How to pay" note; members pay on their own                                                                                       | mixed           | good                  | mixed     | good     |
| **B. A "Pay with Cash App" button that opens the treasurer's Cash App with the amount filled in, plus an optional short note for other ways to pay** | **good**        | **good**              | **mixed** | **good** |
| C. Take the payment inside the app                                                                                                                   | good            | mixed                 | poor      | poor     |
| D. No app change; put instructions at the top of the dues sheet                                                                                      | mixed           | good                  | mixed     | good     |

**Decision: B**, the user's own idea. Its weakest axis is risk: a mistyped $cashtag sends real money to a stranger.

- **A rejected:** it leaves the member to copy a name and an amount by hand.
- **C rejected:** fees, refunds and responsibility for money, for a chapter of about 50.
- **D rejected:** the answer would not be on the screen that raises the question.

How it works:

- The button shows in the dues pop-up only when the member still owes money and a $cashtag is set.
- It opens `https://cash.app/$cashtag/amount`. The member confirms the payment in Cash App.
- The optional note for other ways to pay was removed before release at the user's request ("for now"), so Cash App is the only way shown.
- On Home, the Dues row shows a gold Pay pill when the member owes money and a $cashtag is set.
- The app cannot tell that someone paid. The balance drops only when the treasurer updates the dues sheet, and the pop-up must say so, to stop people paying twice.
- Cash App is the only place money moves. The app stores no payment details beyond the $cashtag.

### 3. Any officer or admin can change the $cashtag

| Option                                                        | User experience | Technical correctness | Risk     | Cost     |
| ------------------------------------------------------------- | --------------- | --------------------- | -------- | -------- |
| **A. Any officer or admin, like the rest of Dashboard setup** | **good**        | **good**              | **poor** | **good** |
| B. Admins only; officers can see it but not change it         | mixed           | good                  | good     | good     |

**Decision: A**, chosen by the user over the recommendation (B). It keeps one rule for the whole setup page, and a new treasurer needs no admin. The poor risk rating means one mistaken or hijacked officer account could redirect everyone's dues. Two safeguards go with it:

- Before saving, the officer opens the link and confirms that the name shown is the treasurer's.
- The setup page shows who last changed the $cashtag, and when.

**B rejected:** safer, but a new treasurer would have to ask an admin.

### 4. Attendance stays out of the app

| Option                                                                                           | User experience | Technical correctness | Risk     | Cost     |
| ------------------------------------------------------------------------------------------------ | --------------- | --------------------- | -------- | -------- |
| A. Try a Google Form at two meetings, then build only if it helped and its limits got in the way | mixed           | good                  | good     | good     |
| B. Build check-in now                                                                            | good            | mixed                 | mixed    | good     |
| **C. Leave attendance out and keep calling names**                                               | **poor**        | **good**              | **good** | **good** |

**Decision: C**, chosen by the user over the recommendation (A). Its weakest axis is user experience: the slow roll call stays.

- **A rejected:** the user chose not to pursue check-in for now.
- **B rejected:** it would be the biggest addition since the internship tracker, with nothing yet showing that it works better.

### 5. If attendance ever comes back, the Scribe's sheet stays the record

| Option                                                                   | User experience | Technical correctness | Risk      | Cost     |
| ------------------------------------------------------------------------ | --------------- | --------------------- | --------- | -------- |
| **A. The Scribe's sheet stays the record; the app writes marks into it** | **good**        | **good**              | **mixed** | **good** |
| B. The app becomes the record and the other sheets switch to it          | mixed           | mixed                 | poor      | good     |
| C. The app keeps its own list and the Scribe copies it over              | poor            | poor                  | mixed     | good     |

**Decision: A.** This limits a future design and commits to nothing now. Recruitment and the instructors read this sheet, so they would not have to change anything. Its weakest axis is risk: the app would need edit access to a sheet others rely on. It should write to only one attendance column per event, and never over a mark the Scribe made.

- **B rejected:** it breaks the sheets that depend on the Scribe's.
- **C rejected:** it adds a second copy step to a job that is already slow.

## Routine choices

- **Problems worth solving:** how to pay dues, and attendance.
- **Amount:** the button starts with the full amount still owed, and the member can lower it in the pop-up before tapping Pay. It refuses zero, or more than they owe. This covers people who pay in parts.
- **Usage check:** run a one-off, read-only count of active members on the live database, with no names and no new tracking. The query was given to the user; no result has been recorded.
- **What is wrong with attendance:** taking it is slow for officers. Disputes over percentages were not picked.
- **How attendance is taken:** on the Scribe's Google Sheet, which recruitment and the instructors read for their own sheets.
- **Slow part of attendance:** calling out or spotting about 50 people one by one.

## Verified facts

From reading the code on 2026-12-29:

- The dues pop-up (`DuesDialog` in `frontend/src/dashboard/StandingDialogs.tsx`) shows the amount still to pay, status, charged, paid and a sheet link. It says nothing about how to pay.
- The app works out the amount still to pay as charged minus paid, never below zero.
- Dashboard setup is open to officers and admins (`dashboard.manage`).
- `dashboard_sources` has no field for a $cashtag, a payment note, or who last changed them. Storing these needs a database migration, which goes out through the release pipeline.
- The app's Google service account has read-only access to Sheets and Calendar.
- Home shows only the next 3 events, and tapping one does nothing. The user did not report this as a problem, so it is left alone.
- Each signed-in device's session moves to 30 days ahead when it is used, at most about once a day. That is what makes the usage count possible.

From project notes, not rechecked: the dues sheet has a `PLAN / FULL?` column.

## Risks

- **Tapping from the installed ttapp is untested.** On 2026-12-29 the user confirmed that a tapped link opens the Cash App app; a typed address stays on the website. A tap from the installed ttapp may behave differently, so test that first when building. Keep the `$` as a plain character (not `%24`) and do not send the link through a redirect, since either can stop the app from opening. Without Cash App installed, the website is the fallback.
- **Money sent to the wrong person.** See the safeguards in decision 3.
- **Paying twice** before the treasurer updates the sheet. The pop-up must say the balance updates later.
- **Matching payments.** An older developer forum post says the note cannot be filled in, so the treasurer may have to match payments by Cash App name.
- **Change of treasurer.** An old $cashtag keeps receiving dues until someone changes it. Add this to the handover checklist in `HANDOVER.md`.

## Deferred

- **How a member would prove they are at an event** (a changing code, location, an "I'm here" tap, or the Scribe tapping names). Deferred because attendance is staying out of the app. The recommendation was a short code on the Scribe's screen that changes about every 30 seconds, with a headcount as a backstop. Reopen it if roll call becomes painful enough to try check-in, ideally after a Google Form trial.

## Open threads

None. The Cash App discussion became decision 2.
