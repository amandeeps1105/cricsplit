# CricSplit V1 Spec

CricSplit splits cricket match costs among the players who played, tells each player what they owe, and tracks who has paid. Each player gets a public Form for how quickly they pay.

V1 is a personal tool for Amandeep's teams. The aim is to keep it small and get it into real use.

## 1. Scope

**In V1**
- Login (WhatsApp OTP, with Google as a backup), player profiles, and the public Form
- Teams; one player can be in any number of teams
- Roles: Admin, Captain, Treasurer, Player
- Matches, participants, expenses, three ways to split them, and per-player expenses
- Paying by UPI link or cash, with the Treasurer confirming each payment
- Team dues view, "my dues" view, and a player's history across teams
- Reminders through WhatsApp share links

**Later (Pro)**
- Availability polls
- "Pay later" option for part-payments (a player can already pay part and carry the rest as his balance)
- Advance wallet
- Payment gateway
- Automatic WhatsApp reminders
- Reports and exports
- Reimbursement from the company
- League mode

## 2. Accounts and players

- A player is identified by **phone number**. Numbers are stored as digits with the country code, e.g. `919876543210`. Entering 10 digits assumes India (+91).
- When a captain adds a phone number that isn't in the app yet, an **unverified profile** is created on the spot. It can be added to matches, gets dues, and builds a Form from the start.
- The player **claims** that profile by logging in with the same number through a WhatsApp OTP. Everything recorded so far becomes theirs.
- A profile is linked only **after the OTP is confirmed**. Requesting a code for someone else's number claims nothing.
- While a profile is unverified, a captain of one of the player's teams can correct its name or number. Once it's verified, only the player can change them.
- **One account per person (decided 8 Nov 2026):** there's no separate sign-up. Entering a number that's already registered simply logs into that account with the WhatsApp code. Once WhatsApp codes are live (`NEXT_PUBLIC_WHATSAPP_OTP=on`), anyone who signs in with Google must verify a mobile number once; if that number already has an account, they're told to log in with the number instead.
- **Stay logged in:** a login lasts until the player logs out (cookies kept for 400 days and renewed on each visit). The app lives at one address (www.cricsplit.com redirects to cricsplit.com).
- Google login is a backup. A Google user who later verifies a phone number is moved onto the captain-created profile for that number, but only if their Google profile has no teams or money recorded yet. Otherwise an admin merges the two.
- In the team profile each player shows **Registered** (has logged in) or **Not registered yet** (added by the captain, never logged in). For a player not registered yet, the captain gets an **Invite on WhatsApp** button that opens WhatsApp with a ready invite to that number.
- At first login, the player accepts: *"Your payment history is visible to captains and treasurers of teams you join."*
- **Account safety (section G, live 23 Nov 2026):** a change is confirmed by the other channel too. Changing or removing a
  saved UPI ID, and adding or changing an email, need a WhatsApp code (last 10 minutes). A number change needs an email
  that's trusted (Google, verified before 23 Nov, or 7 days after verifying): a one-time link to it (Confirm button) then a
  code to the new number within 15 minutes. After a number/email change: notices to old and new (WhatsApp + email), other
  logins signed out, the old number held 7 days, once per 7 days, admin undo within 7 days. Rules: SECURITY.md §8.

## 3. Roles and permissions

| Action | Admin | Captain | Treasurer | Player |
|---|:-:|:-:|:-:|:-:|
| Create a team (you become its captain) | ✅ | ✅ | ✅ | ✅ |
| Rename team, add players, set the team logo | | ✅ | | |
| Appoint or remove the Treasurer | | ✅ | | |
| Remove a player from the team | | ✅ | | |
| Hand over captaincy | | ✅ | | |
| Create or edit matches and participants | | ✅ | ✅ | |
| Add, edit or delete expenses, including single-player ones | | ✅ | ✅ | |
| Finalize a match | | ✅ | ✅ | |
| Approve payments In Review or mark them Not received, record cash and reimbursements | | ✅ | ✅ | |
| See every member's dues in the team | ✅ | ✅ | ✅ | |
| See a player's **full history across all their teams** | ✅ | of current or former members | of current or former members | own |
| Submit "I've paid" (UPI app + UTR, or cash) for review | | ✅ | ✅ | ✅ (former members too) |
| See a public Form card | ✅ | ✅ | ✅ | ✅ |

Rules:
- If there's no Treasurer, the Captain does the treasurer's work.
- A Captain can't remove himself. He hands over captaincy first.
- The new captain must be an active member who has logged in at least once. If the Treasurer becomes captain, the Treasurer role is cleared.
- Captains and Treasurers can look up **only** players who are or were in their team. There is no searching the whole app.
- **Admin** is the app owner, set directly in the database (`profiles.is_admin`). The **Admin page** (/admin, linked from Profile, invisible to everyone else) shows every team (captain, treasurer, players, matches, money owed, payments In Review) and lets the admin:
  - rename a team, or change its captain (when the captain left or lost access)
  - fix a player's name, or the number of a player who hasn't registered yet
  - find players by name or number, see likely duplicates (same name), and **merge** two accounts: teams, matches, payments and history move to the kept account and the other is deleted. Refused when both accounts have their own login (delete the unused login in Supabase first) or both are in the same match.
  - recalculate every Form
  Every admin change goes in the audit log.

## 4. Removed players

- They're marked **"Former member · left <date>"**. All their history stays.
- They can't be added to new matches.
- They can still see and pay pending dues, and Captains and Treasurers can still confirm them.
- Their Form carries on, since it's global.
- Adding them again reactivates the same membership.

## 4a. Deleting an account and writing off dues

- **Coming back on a former number (decided 23 Nov 2026, replaces the earlier rule):** the old record, Form and hold come
  back automatically only after a **Give up**. After a clean delete the number starts fresh; the admin restores the
  history if the player asks (`admin_merge_players`).
- **Deleting an account:** a player can delete his account. If he owes nothing, his personal details are erased at once and he appears as "Former player". If he still owes money, deletion waits until his dues are paid or written off. Full rules are in [SECURITY.md](SECURITY.md#7-account-deletion-decided).
- **Write-offs:** a captain can **write off** what a player owes, with a reason. It clears the balance, stays on record, and never counts as a payment for the Form.

## 5. Matches and splitting

Each match has two states:
- **Draft:** fully editable, and no dues exist yet.
- **Finalized:** dues go live and the Form clock starts.

Edits after finalizing are allowed. Every change is recorded in the audit log, and team members can see the change history of matches and expenses.

Each expense has an amount, a category (ground, balls, umpire, food, drinks, travel, equipment, other), **who paid it upfront**, and one of three split types:

| Split type | Who shares it |
|---|---|
| **Everyone** | Every player marked as playing |
| **Selected** | Ticked players only, e.g. those who ate |
| **One player** | A single player, e.g. their extra drink |

**Rounding** (owner, 18 Dec 2026): each normal share is rounded **down** to the rupee. The whole rupees left over (always fewer than the players sharing) go out ₹1 each: the **Captain** first, or whoever paid upfront if the Captain isn't paying a normal share of that expense (else the player with the smallest id), then the other players on a normal share in the match's player-list order (A to Z by name, capitals ignored). Any paise go to the same first person. So the Captain never pays less than anyone on a normal share, and shares differ by at most ₹1 (up to ₹1.99 on a bill with paise). A waived player or one with a reduced fee never takes any of it. Shares always add up exactly to the bill. *Examples:* ₹109.99 among 11: captain ₹10.99, nine players ₹10, one ₹9. ₹2,199 among 22: everyone ₹100, one player ₹99. Finalized matches keep the amounts they were finalized with.

**Example:** 12 players. Ground and balls ₹7,200 split among everyone, food ₹1,800 among 9 who ate, and a ₹60 drink for p1. That makes p1 owe ₹860, the other 8 who ate ₹800, and the 3 who didn't eat ₹600.

**Automatic re-splitting:** shares are worked out by the database. Whenever players are ticked or unticked, or a waiver or reduced fee changes, every expense in the match re-splits immediately. "Everyone" expenses follow whoever is ticked. Unticking a player who is in a selected-players expense (like lunch) asks you to update that expense first.

### Reducing a fee

The captain or treasurer can set a player's share of an expense to a fixed amount, with an optional reason ("short this week"). The rest of the bill is split equally among everyone else sharing it.

*Example:* ₹6,600 ground fee, 11 players, Rahul reduced to ₹300. The other 10 pay ₹630 each.

### Waiving a player

The captain or treasurer can mark a player **Waived** for a match, with an optional reason ("Player of the match").
- He pays nothing towards that match's **shared** expenses (everyone or selected), and they're split among the others.
- **Personal extras** (single-player expenses, like his own extra drink) are still his. To cover those too, delete the extra or change it to a shared expense.
- To charge a waived player for one particular expense, set him to "charged" on that expense.
- Fees can also be waived for just one expense instead of the whole match.

*Example:* ₹6,600, 11 players, 2 waived. The other 9 share it: ₹733 each with ₹3 left over, so the captain and the next two players in the list pay ₹734.

**Form:** a match where a player owes ₹0 (fully waived) doesn't count towards his score at all: it can't raise or lower it, and it doesn't count towards his first 5 rated matches. With a reduced fee, he's scored on paying the reduced amount.

**Transparency:** players see "Waived · Player of the match" or "Reduced to ₹300" next to the name. Every waiver and reduction is recorded in the change history, with who made it and the reason.

## 6. Money and dues

For each player in each team:

```
balance = shares owed (finalized matches)
        - expenses they paid upfront (finalized matches)
        - confirmed payments to the team
        - amounts written off by the captain
        + confirmed reimbursements from the team
```

A positive balance means the player owes the team. A negative balance means the team owes the player, and the Treasurer pays it back and records the reimbursement. Across a team, all balances add up to zero.

**Who holds the money (decided 9 Nov 2026):** every payment records who actually received it (or paid it out), so "holding" is worked out per person. Changing or removing the treasurer doesn't move money: the old treasurer keeps showing what he holds (beyond anything the team owes him) until he pays players back from it or hands it over. The captain/treasurer records a hand-over as received on Payments ("Team money held by others"); the old treasurer sees what to pass on, with a UPI button, on his Pay screen. Removing or replacing a treasurer who holds money shows a warning first.

**Captain & Treasurer:** with no separate treasurer, the captain is the treasurer and is labelled "Captain & Treasurer". The team profile has "I'll handle the money myself" to take over from a treasurer.

**Deleting or closing a team (9 Nov 2026):** the captain can **delete** a team that has no finalized matches, payments or hand-overs (it's removed completely). A team with history can only be **closed**, once everyone is settled (no drafts, nothing In Review, everyone's net position ₹0): it moves to Closed teams, history and everyone's Form stay, and no matches or players can be added until it's reopened. The admin can delete any team (Form is recalculated).

**The collector:** players pay the **treasurer** (or the **captain** if there's no treasurer). Money he collects is **held** by him, and his real position is what he's owed for upfront costs minus what he's holding. So he never has to "pay himself":
- If he's holding more than he's owed, the app shows "Holding ₹X". He uses it to pay back other players who paid upfront, or keeps it for the next match.
- If he's holding less, the app shows "Team owes you ₹X". That closes as players pay.

Across a team, everyone's net position adds up to zero.

**Payments**
- **UPI:** on the **Pay** screen, the player taps **"Pay with a UPI app"**, which opens GPay, PhonePe or Paytm with the collector's UPI ID and the amount filled in. He can also copy the UPI ID.
- **Telling the team (decided 8 Nov 2026):** the player picks how he paid (GPay, PhonePe, Paytm, CRED, BHIM, Other UPI app, or Cash). For UPI, the 12-digit UPI reference (UTR) is required. He taps **Submit for review**: his payment time is **locked** and the payment shows **In Review**.
- The captain/treasurer sees an **In Review** count on Home and in Payments, checks his account, and taps **Approve** (it becomes **Paid**) or **Not received** with a reason.
- **There is no automatic approval.** The player's grade uses the locked time whenever it's approved, so a slow treasurer can't hurt it.
- **The same UTR can't be used twice** (across all teams), unless the earlier one was rejected.
- **Undo (within 7 days):** a "Not received" or a reversal made by mistake can be undone; the payment is Paid again at the player's original locked time and any late mark from it is removed. Refused if the player has meanwhile resubmitted the same UTR (approve that one instead).
- **Reversing an approved payment** asks why: "the money never arrived" (late mark, if it was the player's own submission) or "my mistake" (no mark).
- **Reverse freezes (25 Nov 2026):** captains and treasurers can reverse an approved payment until the later of 3 weeks after the match it paid for was finalized (the newest one, if it paid for several) and 7 days after it was approved (so late payments can still be checked). Advances and pay-backs that paid for no match use their own approval date. After that the button is replaced by "Reversing is frozen (3 weeks after the match). Contact the admin if something's wrong." The admin can still reverse. The database enforces the same rule (`payment_reverse_until`).
- The **admin** can mark not received, reverse and undo in any team (not approve or record).
- **Not received** throws the claim out (the due is unpaid again, from its original date) and adds an **extra late mark** to the player's grade. Captains and treasurers see "N payments not received" against the player. Reversing a payment the treasurer entered himself leaves no mark.
- **Paying players back (9 Nov 2026):** when the team owes someone (they paid a cost upfront), the Dues list shows a **Pay back** button for the captain/treasurer. On Payments, under **Pay players back**, each player has "Pay ₹X by UPI" (opens UPI with their real ID and the amount, for the collector) and one-tap **Mark paid by UPI** / **Paid in cash**, which records the refund for the full amount; a different amount or date goes under "Paid a different amount". Once everyone's paid and paid back, Dues shows **All square**.
- **Cash the treasurer collected:** he can still record it himself with the date received. It counts as paid straight away.
- A wrong payment can be **rejected or reversed** by the Captain or Treasurer, with a reason. Nothing is deleted, so the record stays.

## 7. Form (A+ to E, public)

Named **Form** (8 Nov 2026; was "Pay Grade"): in cricket, being "in form" means doing well, here paying on time. The database still calls it `pay_grade`.

- **One due** = one finalized match in which the player's total share is more than ₹0.
- The clock starts at **finalization**, not on the match date.
- **Paid time:** within each team, money is applied to the **oldest due first**. Money includes upfront spends, confirmed payments, and reimbursements counted as negative. A due is paid at the moment the player's money first covers it and all older dues. For UPI, the time used is when the player tapped "I paid", not when the Treasurer confirmed. For cash, it's the date received.
- An advance paid before the match counts as paid instantly.
- **Unpaid dues** count at their current delay.
- **In Review:** a due that only a not-yet-approved payment covers is left out of the grade until it's decided. Approved: paid at the locked time. Not received: unpaid again, plus one late mark (0 points) at the time it was rejected.

| Days to pay | Points |
|---|---|
| 0–1 | 1.00 |
| 2–3 | 0.85 |
| 4–7 | 0.65 |
| 8–14 | 0.35 |
| 15–30 | 0.10 |
| More than 30, or still unpaid | 0.00 |

**Points** = the weighted average over the **last 20 dues**. The most recent due has weight 1, the one before 0.9, then 0.81, and so on. Players are graded **from their first due** (decided 8 Nov 2026). Under 5 dues, the profile says "Based on N matches so far".

| Grade | Name | Rule |
|---|---|---|
| **A+** | Exceptional | Not a single late payment (all within 3 days) in the graded dues, and nothing overdue |
| **A** | Excellent | Points 0.80 or more |
| **B** | Good | 0.60 or more |
| **C** | Average | 0.40 or more |
| **D** | Slow | 0.20 or more |
| **E** | Very slow | Below 0.20 |

"Late" means more than 3 days after the match is finalized. The grade replaced the earlier 300–900 score, which players found confusing.

**Unpaid dues always count, at full weight (1), however old they are.** A player can't outrun a debt by playing 20 more matches elsewhere. Once he pays it, the due goes back to the normal last-20 rule, so old late payments fade away over time.

**Playing for several teams:** oldest-first applies **within each team**. Paying Team B never clears dues owed to Team A, because that money went to a different treasurer. The score combines dues from all teams.

The **public card** shows name, photo, verified badge, Form, player types (any of Batter, Bowler, All-rounder, Wicket-keeper), number of dues graded, on-time % (paid within 3 days), and average days to pay. It **never** shows phone numbers, UPI IDs, amounts, or team names. Any logged-in user can view it, one player at a time (there's no list of all players).

Form is worked out in the database (`pay_grade_calc`) after every payment, approval and finalized match, and nightly, and stored on the profile. `src/lib/money/payScore.ts` is the reference copy the tests compare it with.

## 8. Notifications (V1)

- When a match is finalized, the Treasurer gets a **"Share to group"** button. It creates one WhatsApp message with everyone's amounts and a link.
- There's also a **wa.me link** for each player: "Hi Rahul, your dues for 12 Nov vs Infosys: ₹860. Pay here: …"
- An **overdue list** shows each overdue player with a one-tap reminder.
- Push notifications work if the player adds the app to their home screen.

## 9. Screens

- **Bottom tabs** (Home, Teams, new match, Payments, Profile) show on every signed-in screen except step-by-step forms that have their own bottom button (new team, new match, edit match, add/edit cost) and the sign-in screens.
- Squad lists are sorted **A to Z by name** (current players, then former players).
- Profile photos and team logos open a **crop** window (drag, pinch or slider to zoom) before uploading.

1. Login, then profile setup (name, UPI ID, photo, history-visibility consent)
2. My Dashboard: total owed across teams, my teams, my Form
3. Team page: members, roles, and dues (dues for Captain and Treasurer only)
4. Team settings: add player, appoint Treasurer, remove player, hand over captaincy
5. Create or edit match: date, opponent, venue, who played
6. Add expense: amount, category, who paid, split type, with a live preview of shares
7. Match summary: everyone's share and status, and share/remind buttons
8. Pay screen: amount, "Pay via UPI", "I paid" with UTR
9. Payments (Treasurer): payments In Review, record cash and reimbursements
10. Player profile: public card, plus history for those allowed to see it

## 10. Technical decisions

- **Stack:** Next.js (installable web app), Supabase (Postgres, Auth, Storage) in the Mumbai region, hosted on Vercel.
- **Money** is stored as integer **paise**.
- **Security:**
  - Logged-in users can only **read** tables, and row-level security decides which rows.
  - **All changes** go through database functions that check the user's role and validate the data. For example, shares must add up to the bill, sharers must be marked as playing, and a payment date can't be in the future.
  - The splitting maths runs in the app (`split.ts`), and the database re-checks it.
- **Data protection:** see [SECURITY.md](SECURITY.md) for who sees what and how personal data is protected.
- **Audit log:** every change to teams, members, matches, expenses and payments, with who made it.
- **Renaming the app:** change `src/config/app.ts` only.
- **WhatsApp OTP:** Supabase Auth's "Send SMS" hook, sending the `cricsplit_login` authentication template through the WhatsApp Cloud API. No DLT registration is needed.

## 11. Open items

- Real WhatsApp number and the "CricSplit" display name, once the new SIM is active
- Get the `cricsplit_login` template approved, and create a permanent access token
- Google Cloud OAuth setup for the backup login
- The scoring job's schedule (nightly, plus after each payment confirmation)

**Who owes what on a finalized match (25 Nov 2026).** Rows run: collector, not paid, part paid, In Review, paid, then
players with nothing to pay; names in natural order ("Player 2" before "Player 10"). Each row can show:
- everyone who played: the paid date(s) ("Paid 12 & 18 Nov"), "₹300 of ₹510 paid · ₹210 left", "Reduced from ₹510:
  reason", waived with reason, extra costs/refunds added later ("+₹50 Balls (9 Nov)"), "Paid ₹X upfront (Ground)", and on
  the collector's row "Collected ₹X so far";
- captain, treasurer and admin only: how it was paid (app name or Cash; never UPI ID or UTR) and "In Review since <date>".
Data: `match_pay_details(match)`; dates use the same oldest-match-first rule as everywhere. This replaces the 19 Nov
rule that showed only Paid / In Review / Part paid / Not paid (no dates, no amounts). Phone numbers, UPI IDs, UTRs and a
player's dues in other matches stay private.
