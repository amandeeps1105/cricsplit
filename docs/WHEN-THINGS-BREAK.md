# When something breaks on Live

Steps you can follow half asleep. Take them in order and stop when Live works again. Nothing here needs a key or a
password pasted anywhere. For a data leak use `docs/BREACH-PLAN.md` instead.

## 1. What is broken? (2 minutes)

1. Open https://cricsplit.com/api/health
   - `{"ok":true}`: the website and the database both answer. The problem is one screen or one feature.
   - `{"ok":false}`: the website is up, the database isn't. Go to section 4.
   - Nothing opens: the website is down. Look at https://www.vercel-status.com, then section 2.
2. Did it start right after a ship ("ship it") or right after running an SQL file?
   - After a ship: section 2. After an SQL file: section 3. Neither: look at Sentry (section 6) and ask Claude.

## 2. A bad ship: put the previous website back (1 minute)

1. Vercel -> project `cricsplit` -> the **Production Deployment** box -> **Instant Rollback** -> confirm. The free plan can
   go back **one** ship only, and only if that deployment hasn't been deleted.
2. Check cricsplit.com and `/api/health`.
3. **Remember:** after a rollback Vercel stops putting new ships on cricsplit.com. When the fix has been shipped, press
   **Manage** in the same box, pick the new deployment, **Confirm**, and check that cricsplit.com shows the fix.

What it does and doesn't undo:
- Website only. The database stays as it is. That is normally fine: SQL always runs before the ship, so the old website has
  already worked with the new database for a while.
- Vercel's settings (environment variables) go back to what they were when that version was built.
- The phone app isn't changed.

Can't roll back? Ask Claude: "undo the last ship". That is a new commit (`git revert`) on `beta`, tested by GitHub
(about 18 minutes), then "ship it". `main` can't be force-pushed, on purpose.

## 3. A bad SQL file

**First stop the damage:** Admin -> App switches, turn off the feature the file belongs to, if it has a switch.

1. **The file showed an error in the SQL Editor:** normally nothing was changed, because the whole file is cancelled together.
   Send Claude the error text and don't run it again.
2. **It ran, but something is wrong now:** run its undo file, if it has one: `supabase/undo/<same name>.sql` (Claude sends it
   together with the SQL file). Supabase -> project `cricsplit` -> SQL Editor. Read the top of the file first: it says what is
   lost by undoing.
3. **No undo file, or the undo would lose data:** don't try things on Live. Ask Claude for a repair file, run it on
   `cricsplit-beta` first, then on `cricsplit`.
4. **Data was deleted or overwritten:** section 5.

If the website now needs what the undo removes, roll the website back first (section 2), then run the undo.

## 4. The database doesn't answer

1. https://status.supabase.com: if Supabase has a problem, wait; nothing on our side helps.
2. Supabase -> project `cricsplit`. **Paused**: click Restore. **Over a free-plan limit**: the page says which one.
3. Restarting (Project Settings -> General -> Restart project) takes a few minutes and loses no saved data.
4. When it's back, `/api/health` says `{"ok":true}` within a minute.

## 5. Getting data back from a backup (last resort, never alone at night)

- The newest backup is from about 2 am. **Restoring everything loses every match, cost and payment entered since then.**
- So don't restore over Live. Restore into a **new** Supabase project, find the lost rows there, and copy only those back.
  Ask Claude to do the steps with you. How to open a backup: `docs/BACKUP.md`, "Restoring".
- UPI IDs can't be read in another project (their key never leaves the original one); players would type theirs again.
- Payment screenshots and photos aren't in the backup.

## 6. Where to look

| Where | What | Kept |
| --- | --- | --- |
| Sentry -> Issues | Errors (these also email you) | 30 days |
| Sentry -> Explore -> Logs | Handled problems: refused or failed login codes, failed uploads, failed daily run, "database didn't answer", and every save or page the database failed in a way nobody planned for (someone saw "Something went wrong") | 30 days (search 7 days at a time) |
| Admin -> Messages | Every WhatsApp message: sent, delivered, failed | in the database |
| Vercel -> Logs | Everything the server wrote | about 1 hour |
| Supabase -> Logs | Database and login service | about 1 day |

Every line in Sentry -> Logs has labels to filter by (28 Dec 2026): `area` is `login`, `whatsapp`, `reminders`, `uploads`, `database`, `app-api` or
`health`; the level is `warn` (refused on purpose, or puts itself right) or `error`. For `area:database`: `call` is the database function or table, `code` the
error code, `about` the rule or column it named, `ms` how long it took. What the person typed is never there.

**When Supabase goes silent** (28 Dec 2026, `src/lib/wait-limits.ts`): the server gives up after 12 s (files 30 s, the login check 8 s). A page then says
"Something Went Wrong", or "That Took Too Long" when the login couldn't be checked; nobody is logged out. Look for `result:no_answer` in Sentry -> Logs.

Phone numbers, emails, UPI IDs and UTRs are removed before anything goes to Sentry. The Vercel logs show numbers masked.

## 7. Afterwards

Tell the players if they noticed (Admin -> Announcement). Write down what happened, when, and the fix, and have Claude add a
test so it can't happen again.

## Before every ship with an SQL file

1. Claude sends the SQL file **and its undo file**, both tried on a copy with data (undo rules: `supabase/undo/README.md`).
2. If the file changes or deletes existing rows: first GitHub -> Actions -> **Nightly backup** -> Run workflow, and wait for
   green. It replaces that day's backup with one from this moment.
3. `cricsplit-beta` first, then `cricsplit`, then "ship it".
