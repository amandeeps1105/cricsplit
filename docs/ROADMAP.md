# CricSplit Roadmap

What's built, what's next, and what's saved for later. Update this as plans change.

## Done recently

- Who holds the team money is tracked per person; hand-overs; Captain & Treasurer; delete (unused) or close (settled) a team; admin delete, 9 Nov 2026
- Fixes (9 Nov 2026): "DELETE requires a WHERE clause" on Add a cost (and the same hidden problem in the Form calculation; a test now catches it); buttons no longer freeze while the page refreshes; squads A to Z; tabs on every screen; rounding goes to the captain; crop tool for photos and logos
- Profile: Mobile number row to add, verify (WhatsApp code) or change your number; shows once WhatsApp codes are live, 8 Nov 2026
- "Pay Grade" renamed to **Form**; UPI IDs encrypted and masked for everyone (admin too); phone numbers masked; payments can be undone within 7 days and reversals ask why; duplicates only flagged when an unregistered or number-less account is involved, 8 Nov 2026
- Dark mode: Auto / Light / Dark in Profile, saved on the device, no flash on open, 8 Nov 2026
- Admin page (/admin): every team at a glance, rename a team, change a captain, fix a name or an unregistered number, find and merge duplicate accounts, recalculate grades; all logged, 8 Nov 2026
- Stay logged in (400-day login, refresh fix, one web address); Google sign-ins must verify a mobile number once WhatsApp codes are live, and a registered number can't make a second account, 8 Nov 2026
- Payments In Review: player picks the app and enters the 12-digit UTR, time locked; captain/treasurer approves or marks Not received (late mark); one UTR used once, 8 Nov 2026
- Form calculated in the database from the first match: after every payment, approval and finalized match, and nightly at 3 am, 8 Nov 2026
- Profile photo upload and several player types per player (e.g. Batsman + Wicket-keeper), 8 Nov 2026
- Buttons, labels, tags and titles in Capitalised Words; headlines and explanations stay as sentences, 8 Nov 2026
- Splash intro (5 seconds, once per app open, name and tagline animate in) and the split-ball logo, 8 Nov 2026
- Login right on the landing page: mobile number or Google, no separate page, 8 Nov 2026
- Team profile: team logo (captain uploads), Registered / Not registered yet, one-tap WhatsApp invite, add and remove players, 8 Nov 2026
- Matchday design with bottom tabs (Home, Teams, new match, Payments, Profile), 8 Nov 2026
- Form A+ to E replaces the 300-900 score, 8 Nov 2026
- Profile tab: edit name, UPI ID and player type, 8 Nov 2026
- Server moved to Mumbai and instant loading screens, 8 Nov 2026

## Next up (V1)

1. ~~Paying and confirming~~ **Built 8 Nov 2026:** Pay screen (UPI link, copy UPI ID, "I've paid" with UTR) and Payments screen (confirm / not received, record cash, record refunds, history with reverse).
2. **Edit my profile** (requested 8 Nov 2026)
   - Add or change a photo: square-cropped, resized on upload, max 2 MB, JPG/PNG/WebP. Stored in Supabase Storage.
   - **Decided:** the photo is public, shown on the public score card with the name and Form (same as the rest of the public card).
   - Edit name and UPI ID.
   - **Player type:** Batsman, Bowler, All-rounder or Wicket-keeper. Shown on the player's public card and in the squad list.
   - **Decided:** just these four for now. Batting hand and bowling style wait for player feedback.
   - Delete account (the rules are already built in the database).
3. ~~Dark mode~~ **Built 8 Nov 2026.** (requested 8 Nov 2026)
   - Follows the phone's setting by default, with a toggle in the profile menu (Light / Dark / Auto).
   - The choice is remembered on the device.
   - The scoreboard panels stay dark in both modes. The rest of the app gets a deep-green night palette, not plain black.
4. ~~Form job~~ **Built 8 Nov 2026.**
5. **Real WhatsApp number:** swap in the new SIM's number and get the "CricSplit" display name approved.
6. ~~Google sign-in~~ **Built 8 Nov 2026.**
7. **Automatic WhatsApp invites:** when the captain adds an unregistered number, send the invite from the CricSplit number automatically. Needs an approved utility template and the real number. Until then the captain taps "Invite on WhatsApp".

## Pro version (later)

- **Themes** (requested 8 Nov 2026): team colour themes, e.g. pick your team's kit colours for its pages, plus a few ready-made themes. Built on the colour tokens already in `globals.css`, so it's a palette swap, not a redesign.
- "Pay later" option for part-payments
- Advance wallet / team kitty
- Payment gateway (automatic confirmation)
- Automatic WhatsApp reminders
- Availability polls before matches
- Reports and exports, company reimbursement
- League mode
- When the treasurer changes, hand over the team money he's holding (today it's all treated as held by the current collector)
- Spreading a written-off amount across the team, instead of leaving it with whoever paid upfront

- **Later:** when an account is erased, also delete the player's photo files from Storage.
