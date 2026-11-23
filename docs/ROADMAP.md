# CricSplit Roadmap

The big picture: what's built, what's next, and what's saved for later.

- **How each feature works, its rules and ready answers for players:** the owner's *CricSplit Feature Guide*
  (https://claude.ai/artifact/Vph8NPxmWzzZ9EFe2sma87). Keep the two in step.
- **The next build, with the owner's decisions:** [docs/NEXT-BUILDS.md](NEXT-BUILDS.md).

## Built

### 23 Nov 2026
- **Account safety (section G):** changing or removing a saved UPI ID, and adding or changing an email, need a WhatsApp
  code; a number change needs a link to a trusted email plus a code to the new number. Notices by WhatsApp
  (`cricsplit_account_changed`) and email (Resend), other logins signed out, old number held 7 days, once a week,
  admin Login changes page with undo. "Check before paying" on Pay for 48 hours after a collector's UPI change.
  Privacy notice and Help updated. Returning numbers bring the record back only after a Give up.

### 19 Nov 2026
- **Privacy notice rewritten** for India's DPDP law: who runs it, legal basis, every WhatsApp message we send, the
  companies that help run CricSplit, cookies, how long data is kept, breach notice, rights and grievance officer.
- **Open-source licences** page (`/licences`); **breach plan** for the owner (`docs/BREACH-PLAN.md`).
- **Automatic WhatsApp messages only after a player's first login** (reminders, amount changed); players a captain
  added who never logged in get only the team invite. Privacy notice names service providers by kind.
- **Open match splits:** everyone who played a match sees each player's share and Paid / In Review / Part paid /
  Not paid for that match. Total dues and payment history stay private.
- **Security hardening:** clean names and text, no links in WhatsApp text, constant-time secret checks,
  invoker views, per-person limits, a guarded error relay (`docs/SECURITY.md`).
- **Opening from the Home Screen:** the CricSplit intro plays every time, straight from the phone, while the
  server wakes up; the iPhone launch screen is its first frame. Admin Speed table times app opens.
- **Tabs without the grey flash:** screens you just opened are kept 30 s; the outline shows only on a real wait.

### 17 Nov 2026
- **Announcements** (admin): a title and message on the landing page, players' Home, or both, with an optional end date.
  One at a time; players close it with ✕; plain text, no links.
- **Terms of Service** (`/terms`): run by Amandeep Singh; 18 and over; New Delhi courts. Linked from login, landing page,
  Profile, Help and the privacy notice.
- **New crop tool** for photos and team logos: drag any way, pinch or slider zoom, Reset.
- **Record a cash payment:** "Who paid?" lists the current squad (owing first); people who left only while they owe,
  marked; never the collector. Date fields fit their cards on iPhone.
- **Phone polish:** no long-press "Open / Copy Link / Share" pop-up on links, buttons and pictures; ⓘ tips stay on screen.

### 16 Nov 2026
- **Archiving:** a match locks for good 14 days after it was first finalized, or earlier by the captain once everyone has paid.
- **Adjustments** on archived matches (captain only, always with a reason): extra costs and refunds. A big extra cost
  (more than the match total) gets a typo check and 48 hours in which players can question it; still questioned after that,
  the admin settles it. "This was a mistake" adds a linked correction. Never affects Form. WhatsApp "amount changed" message.

### 15 Nov 2026
- **Faster tabs:** page outlines, the four tabs prepared in the background, Home loads in one round. Admin "Speed on your phone" table.

### 14 Nov 2026
- **Former players list:** only people who left with history, folded, with when they left, matches played and what they owe.
- **Add to Home Screen** card on Home (Android install button, iPhone Safari steps); offline page. Setup checklist only
  when the captain can create matches, with a Hide button.
- **Match PDF** (admin): costs, shares, payments with dates, a reference number and a QR code to a public check page (summary only).
- **Admin phase 2:** add or remove players in any team; per-player "can't start teams"; sign-ups switch; admin pages need
  a WhatsApp code from the last 30 minutes.
- **Help:** ⓘ tips, "How CricSplit works" guide by role with pictures, welcome slides for new players, captain checklist.
- **WhatsApp messages:** payment approved, team invite, automatic dues reminders (days 2 and 5, then weekly up to 3 more), message log for the admin.
- **Write-offs:** Forgive or Give up, and the captain chooses who covers it (one player who played, or the whole team).
  Given-up players are on hold for 6 months; deleted numbers are remembered (as a fingerprint) for 12 months, and a
  returning player gets his history back (since 23 Nov: automatically only after a Give up; otherwise on request).

### 9 to 11 Nov 2026
- Live (cricsplit.com) and Beta (beta.cricsplit.com) as separate copies, each with its own database.
- Admin dashboard: overview, players, teams, matches, activity; app switches (only the admin starts teams and adds matches while off).
- Pay screen: a button per UPI app and Copy UPI ID. Team page: match stages (Draft, Collecting, Settled) and a compact squad card.
- Remind unpaid on WhatsApp, "same players as last match", error alerts (Sentry), nightly backups.
- Delete my account (with a WhatsApp code); email in Profile; Help & account card with FAQs.
- Team money: who holds it, hand-overs, captain and treasurer; delete (unused) or close (settled) a team.
- End-to-end browser tests on a phone-sized screen, running on every push.

### 8 Nov 2026
- Pay and confirm: UPI link, "I've paid" with the 12-digit UTR, In Review, approve or Not received, cash, refunds, reverse within 7 days.
- Form (A+ to E) replaced the 300–900 score, worked out in the database after every payment, approval and finalized match, and nightly.
- Privacy: UPI IDs encrypted and masked for everyone (admin too); phone numbers masked.
- Profile: photo, name, UPI ID, player types; dark mode; Google sign-in; stay logged in.
- Matchday design with bottom tabs; splash intro and logo; team logos, invites, squad management.
- First admin tools (rename team, change captain, fix details, merge duplicates).

## Next

- **Section F (about 1.5 to 2 days):** reports (a player flags a problem with a payment or match), money disputes (raised,
  reviewed by the admin, settled with a note; questioned extra costs can use this too), suspensions and appeals (a
  suspension never wipes dues), and a privacy notice update.

## Saved for later

| Item | Where it came from |
|---|---|
| Captain pays back a credit (cash or UPI) instead of it coming off the next dues | Adjustments, "next release" |
| Match PDF for captains, with a switch per team (maybe Pro) | Match PDF |
| Extra check on extra costs for matches older than about 3 months | Adjustments |
| Optional bill photo for big extra costs; treasurer's approval where captain and treasurer differ | Adjustments |
| Warn the captain when removing a player who still owes | Undecided |
| Refuse account deletion while the player owes (instead of finishing it later) | Undecided |
| Filter noise out of error alerts | Undecided |
| Delete a player's photo files from Storage when his account is erased | Earlier |
| Names in other scripts (e.g. Hindi) print as "?" on the match PDF | Match PDF |
| Vercel Web Analytics for visitor counts on the public pages (no cookies; skip admin pages; one line in the Privacy notice; add by hand on Beta, not with "Vercel Agent") | 21 Nov 2026 |

## Pro version (later)

- **Themes:** team colour themes and a few ready-made ones (a palette swap on the colour tokens in `globals.css`).
- "Pay later" option for part-payments.
- Advance wallet / team kitty.
- Payment gateway (payments approved automatically).
- Availability polls before matches.
- Reports and exports, company reimbursement.
- League mode.
