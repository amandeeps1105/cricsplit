# Under Lights: the approved new look for CricSplit

Approved by the owner (Amandeep) on 23 Dec 2026. **This is a new look only.** Every function, money rule, privacy rule
and database rule stays exactly as it is. **All seven groups are Live since 29 Dec 2026 (`731c7e4`).**

## What is in this folder

| Path | What it is |
|---|---|
| `design/index.html` | The clickable design. Home, Match and Pay, all the CSS, and the shared script |
| `design/screens.js` | The other 27 screens, pop-ups and icons |
| `design/*.webp`, `*.woff2` | Final pictures and fonts. `t-*` and `today-*` are pictures of the old app, for comparison only |
| `screens/NN-name-light.webp`, `-dark.webp` | Full-length pictures of all 30 screens, in both modes |
| `screens/x-*.webp` | Other states: tabs, open Profile sections, Pay step 2 |

Open the design (it needs a small local server, a double-click is not enough):

```sh
cd docs/under-lights/design && python3 -m http.server 8123    # then http://localhost:8123
```

Pick a screen at the top, and switch day/night. The same page online (private to the owner):
https://claude.ai/artifact/QTwGchA3YwjAo7SBxmx5aQ

**The CSS in `design/index.html` is the exact spec.** Read sizes, colors and spacing from there, not from the pictures.
Later rules override earlier ones ("round 4" and "round 5" near the end of the `<style>` block are the latest decisions).

## How to work

1. `git pull` the latest `beta`, then read `CLAUDE.md`, this file, and the design files for your group.
2. One group per session. Explain the plan in plain English first and **wait for the owner's GO**.
3. Before changing anything, record the speed (`e2e/perf`) so there is a "before" to compare with.
4. Build. Match the design in light and dark. If something can't match, or the design seems to miss a feature the app has,
   **tell the owner before deciding**. He was unhappy once when a design was only partly built.
5. Run every check in `CLAUDE.md`. Tests may be updated for a new label or position, never weakened or skipped.
6. Compare with `screens/` at 360, 390 and 768 px wide, light and dark. No sideways scrolling.
7. Speed: no screen more than 0.1 s slower than before.
8. Push to `beta`, tick the group below, show him screenshots next to the design, and wait for his OK.
9. `main` (Live) only when he says "ship it". The Pay screen also needs his real ₹1 payment test before Live.

## Groups

- [x] **1. Shared parts:** color tokens, buttons, fields, cards, tickets, glass tabs, bottom bar, open/close sections, icons,
      pictures, sky. Also keep the design files out of the build: add `@source not "../../docs";` below the Tailwind import in
      `src/app/globals.css`, and `docs/under-lights/design/` to `.graphifyignore`.
- [x] **2. Welcome and log in, Home** (player and captain). On `beta`, owner's OK 23 Dec 2026
- [x] **3. Teams, Team, Match** (with full split table), and the captain's **Draft match** and **Shared match** (moved here
      from group 6: they are the same page). On `beta`, owner's OK 23 Dec 2026
- [x] **4. Pay, Payments**. On `beta`, owner's OK 23 Dec 2026. His real ₹1 payments on Beta: CRED 23 Dec, Google Pay and PhonePe
      29 Dec
- [x] **5. Profile, Help, Notifications and activity, Are you playing?** On `beta`, owner's OK 24 Dec 2026
- [x] **6. Captain**, in two halves. On `beta`, owner's OK 24 Dec 2026:
      - [x] **6a.** New match (new, repeat, edit, team picker), Add a cost (and edit), Ask who's playing (and change details), Start a team.
            On `beta` 24 Dec 2026; the owner moved on to 6b the same day
      - [x] **6b.** Team profile, Collect and approve, the pay-back QR check, the new Pay wording, Help pictures of Collect and Squad.
            On `beta` (`d1abd5e`), owner's OK 24 Dec 2026
- [x] **7. The last one**, in three parts (owner, 24 Dec 2026):
      - [x] **7a.** Admin: 11 pages (Overview, Players, Teams, Matches, Activity, Messages, Announcements, the inbox's three, App Switches)
            and its lock screens. On `beta` (`1228de3`), owner's OK 24 Dec 2026
      - [x] **7b.** The pages not drawn yet (below), plus "email confirmed" and "confirm your new number": on `beta`
            (`10bc39e`), owner's OK 24 Dec 2026
      - [x] **7c.** A full check of the whole website, and what was left of the old look removed. Built 24 Dec 2026, shipped with the rest 29 Dec 2026

**Built in group 1 (23 Dec 2026, owner's OK the same day), use these:**
- Colors: tokens in `src/app/globals.css` (`accent-1/2` = charcoal by day, steel at night; `field`; `stub`). The two dark blocks must stay the same.
- `ui.ts` buttons, fields, `ui.card` (`.card-surface`); `.glass`, `.glass-strong`, `.glass-button`; `.pill` / `.pill-on` for filters.
- `GlassTabs` (two to four choices: tabs, radio or buttons), `Tabs`, `Fold` (put `.under-topbar` on its card if something is stuck to the
  top of the page), `Ticket` + `TicketStub`, `Ground` (photo; `sky` on Home only), `.ground-sheet`, `Grass`, payment signs in `icons.tsx`.
- `glass.ts`: the bending edge and dragging the lens. Pictures: `src/assets/under-lights` (only the current mode's are downloaded).
- Speed: `node e2e/perf/tabs.mjs` and `node e2e/perf/pages.mjs` before and after each group.

**Built in group 2 (23 Dec 2026), use these:**
- `Ground` now takes `top` (what stands on the photo) and `room` (how tall that usually is, in % of the width): with large text or a
  long heading the photo slides down, so words never run over the stands. `GroundSheet` (add `grass` to end on the grass).
- `GroundPreload` before `Ground`: asks for the photo early. Without it the photo came 0.3 s after the page. Add each new photo there.
- `.board` strip, `BendGlass` (the glass behind a strip or button), `HomeSkeleton`, `RemindButton` (asks which team if there are several).
- Speed, 4G, before → after (ms): front page 476 → 516, Log in 476 → 492, Home 364 → 400.
- Owner's choices: Home's round shortcuts are gone (buttons, bottom bar and + cover them); Activity, the amount beside each team, all
  notices, and "Want it for your team?" stay. The Welcome form (`welcome`) waits for group 7.
- React error #418 (the page is redrawn once): cause found and fixed in group 3, see `Steady` below.

**Built in group 3 (23 Dec 2026), use these:**
- `GroundHead` (back arrow, bell, "…" and the name on the photo; `space` = free photo under it), `Board` (the strip), `COLUMN`,
  `PHOTO_TITLE`, `PHOTO_LINE`; `ui.photoButton` / `ui.photoGlass` (buttons on a photo); `Notice`; `dateParts` for a ticket's date.
- `MoreMenu` with `ui.moreItem` lines: the "…" sheet. Forms with a question (Delete) work inside it.
- `Tabs onPhoto`: tabs stand on the photo and stick while scrolling. Leave 4.375rem free at the end of the photo's `top`.
  `initial` opens another tab first; if the open tab goes away, the first one shows.
- `ConfirmSubmit slide`: slide, then the question. `BottomAction bare`: floating bar; leave room with `var(--bottom-action)`.
- `PageMain` for every page's `<main>`, and `Steady` just inside any other tag whose contents come from the server (a list, a row of
  buttons). React redraws the page (error #418) when such a tag's contents are still arriving. 120 opens each, before → after:
  Teams 28 → 0, Payments 28 → 0; all nine main pages 0 in 900. Pages of later groups still use a plain `<main>`: change them too.
- `ground-bright` on `Ground` for the aerial photo (darker glass at night).
- Owner's choices: "Slide to Share Dues" still asks "Finalize this match?"; the split table has its own page (`matches/[id]/split`);
  Dues keeps the WhatsApp button and swipe (tapping a row does nothing); players' Team strip is You Owe, Matches, Players; no big
  logos on Match, the team's name is small above "vs ...". Not added: PDF for players (admin only) and Share for players.
- Speed, 4G, before → after (ms): Teams 320 → 340, Team 332 → 364, Match 352 → 348, split table 320 (new).

**Built in group 4 (23 Dec 2026), use these:**
- `PhotoAmount` (the big thin amount on a photo; `room` = free width in %, so it never runs over the bat), `GroundHead start` (own
  words beside the back arrow), `PaymentRow` (one of my payments, with its sign), `Ticket` without a title (a picture).
- `PaySteps`: Pay's two steps are one page. "I've Paid" adds `#paid` to the address, so the phone's Back returns to step 1; nothing is
  sent between the steps. A reload starts at step 1 (what was typed is gone).
- `PayByQr ticket`: the QR on its ticket. The picture itself is unchanged (the saved one still has the amount and reference under it);
  on screen that caption is cut off. `compactLabel` (Collect, pay back) keeps its look until group 6.
- `SlideSubmit` has one look now. `ProofPicker` has its new look everywhere, so Collect's "Record a payment" shows it already.
- Owner's choices: two steps as designed, with "... only knows once you tap I've Paid and submit"; the full receipt and Let Them Know
  under the ball; To Pay rows with a small Pay button and the match ("vs Infosys, 21 Dec", or "2 matches").
- Checked: the on-screen QR read back to exactly the right payment 18 of 18 times (3 amounts, 360/390/768 px, light and dark);
  React #418: 0 in 240 opens.
- Speed, 4G, before → after (ms): Pay 344 → 380, Payments 328 → 356, QR code shown 1068 → 1041.

**Built in group 5 (23 Dec 2026), use these:**
- `Fold` sections open from the address: put `OpenFromLink` on the page (`/profile#details`, `#login`, `#email`, `#form`). `Tabs` does it by
  itself: `/help#paid-back` opens the FAQs tab and the answer. Link to the section, not just to the page.
- `UpdatesFrame`: Notifications and Activity are two pages behind two tabs; each loads only its own list, and a tab swaps the page in
  place (Back goes to the screen before). `GroundHead bell={false}` hides the bell.
- `PaymentsSkeleton`, `ProfileSkeleton`: the outline while a main tab loads (the old-look `PageSkeleton` is gone).
- Pages without a photo: `GroundHead space={[0, 0]}`, then `PageMain`. On wide screens the bails and coin photos have their own position.
- Owner's choices: no row of six Form badges on Profile; Help keeps its pictures inside each topic; who's in is one list with "Hasn't
  replied" last. Light/Dark is called Day/Night, as in the design. "Add UPI ID" links open Your Details.
- Help's pictures retaken; New match, Add a cost, Collect and Squad retaken in group 6.
- React #418: 0 in 480 opens. Speed, 4G, before → after (ms): Profile 360 → 380, Help 356 → 340, Notifications 336 → 344, Activity 336 → 340.

**Built in group 6a (24 Dec 2026), use these:**
- `PhotoPage`: a form under a photo (coin, aerial, or a shorter aerial), with back arrow, heading and no bell. `ui.photoPill`: a small glass
  button beside the back arrow (Repeat Last Match). `CostPage`: no photo, the name beside the arrow.
- `Faces`: players as round faces, four in a row; real checkboxes, or radio buttons with `one`. `shortNames` (`shared/`) gives "Rahul S."
  when two share a first name. `MatchFields`: a match's boxes with the ticket that follows them. `ui.select` for dropdowns.
- Add a Cost: the number pad, then "Next" shows the details; they stay in the page, so nothing chosen is lost. Editing starts on the details.
- Owner's choices: Reduce and Waive on an Everyone cost are in a closed "Each Player's Share" section, which opens by itself if someone is
  already reduced or waived (or if a reason is missing); no bell on these forms.
- Kept though the design leaves it out: Same as Last Match, the reply-by time, Use phone keyboard, the request form and its messages.
- React #418: 0 in 360 opens. Speed, 4G, before → after (ms): New match 336 → 360, Add cost 344 → 332, Edit match 328 → 368, Ask 340 → 352,
  New team 332 → 352.

**Built in group 6b (24 Dec 2026), use these:**
- Collect is `Tabs` on the sheet: `#review`, `#pay-back`, `#record`, `#history`; `#handover` and `#review-<id>` open the right tab. `Tabs` now
  tells Next about such links, so a save doesn't jump back to the tab before.
- `PayByQr` has one look, the ticket; without `ticket` (paying back, handing over) it has Save QR and Copy UPI ID. `payback-card` in order:
  QR code, screenshot, Mark Paid. `RejectControl`, `RecordForms` and the player pop-up (`PlayerCard`) have the new look everywhere.
- **Anything that covers the whole screen must be drawn on `<body>` (`createPortal`)**: a page with a photo (`.ground`) keeps its contents under the
  bottom bar. "Check before you record" and the full-size screenshot were caught by this; both are fixed.
- `ground-soft` on `Ground`: three lines on the photo, so it starts a little lower and its top edge fades into the sky.
- Owner's choices: "Add a Player" open for a new team only; small "Invite" in the row; the bell stays on both screens; "Team money you're holding"
  when nothing needs checking; disputes under the payments in Review; Pay tells the collector who is owed to keep it from what players pay.
- Kept as the app had it: Record asks for the match first, then the player (the match narrows the players).
- Test 46 scans the pay-back QR code from the screen (`jsqr`, tests only): exactly the right payment 6 of 6 (360/390/768 px, light and dark).
- React #418: 0 in 240 opens. Speed, 4G, before → after (ms): Team Profile 332 → 336, Collect 352 → 364, Pay 344 → 356.

**Built in group 7a (24 Dec 2026), use these:**
- `src/app/admin/frames.tsx`: `AdminGround` (Overview and the lock screens) and `AdminPage` (every other screen: line, name, back to Admin; `wide` for
  Players, Teams and Matches on a computer). `GroundHead column` for a wider head. `InboxFrame`: Reports, Team requests, Logins as tabs.
- The ten sliding tabs are gone: Overview's tiles and "Run the App" lead everywhere. The switches, player limit, app versions, speed and tools moved
  to `/admin/switches` (`#versions`, `#speed`, `#tools`).
- `PlayerSheet`: tap a player for his actions. It closes when a save says so with a toast (`floating`); an error stays in it. `FilterSelect` (dropdown),
  `FilterTabs` (glass), `ShowPicked` (scrolls to the picked pill), `Fold` for each fix of a team.
- Extras the owner said yes to: "Owes Money" (`getPlayersWhoOwe`: reads the whole list, 100 at a time, no database change; needs a filter in
  `admin_players` if there are ever many hundreds of players) and the live preview (`AnnouncementBox`, the same box players see).
- Owner's choices: small second lines in the tiles; masked number and Last seen in the row, email in the pop-up; players per team changes only on Save.
- To do in 7c: the opening animation keeps its movement and gets the night
  colors; the new player's tour must stand above the bottom bar.
- React #418: 0 in 220 opens of Admin. Seen once on a player's page in the privacy test (05), then 0 in about 660 more opens; page errors in tests now name the page.
  Look for it in 7c.
- Speed, 4G, before → after (ms): Overview 328 → 372, Players 324 → 328, Teams 324 → 388, Matches 312 → 340, Activity 316 → 316, Messages 316 → 324,
  Announcements 324 → 328, Reports 312 → 336, Requests 316 → 324, Logins 312 → 324. App Switches 316 (new).

**Built in group 7b (24 Dec 2026), use these:**
- `PlainPage`: a calm page without a photo (`back`, `backTo`, `brand`, or nothing at the top); `PageNote` (a centered note); `Verdict` (how something turned out:
  good, careful, bad). `PhotoPage` now also takes `aerial-low`, `stumps`, `rope`, no back arrow, and `grass`.
- `src/app/error.tsx` is new: a page that fails keeps the bottom bar and offers Try Again (it reports to Sentry like `global-error.tsx`, which stays as the
  last resort and now follows light and dark).
- Terms and Privacy: one card per section, text unchanged (`shared/legal.ts` not touched). Delete Account: nothing hidden behind a tap. Bot check: left alone
  (a see-through strip inside the phone app).
- `fits(page, name)` in the tests: no sideways scrolling at 360, 390 and 768 px; with `SNAP=<folder>` it saves pictures, light and dark.
- React #418: 0 in 280 opens. Speed, 4G, before → after (ms): Welcome 308 → 372, Join link 312 → 360, Not found 316 → 332, the rest within 12.
  `MORE=1 WHO=3 node e2e/perf/pages.mjs`.

**Group 7c (24 Dec 2026):**
- Removed: the obsidian card, the painted sky, `label-mono` and its font (IBM Plex Mono), `TopBar`, `HeroHeader`, `HeroCard`, and the colors only they used.
- The opening animation, the Home Screen opening (`public/start.html` and the iPhone launch pictures, made by `scripts/launch-images.mjs`) and "Turn your phone upright"
  have the night sky (`.night-sky`); their movement is unchanged. The offline page and the phone's own bar color match the new sky.
- The new player's tour is drawn on `<body>`, above the bottom bar.
- Checked, as visitor, player, captain and admin, light and dark (102 opens): no sideways scrolling at 320 to 1280 px, no page errors, no text with too little contrast
  (axe, WCAG AA; words standing on a photo can't be measured by it and were looked at).
- React #418 (the page redrawn once while it opens): cause found. When a page arrives in slow pieces, any plain tag on a server page whose contents
  come in a later piece trips React, not only `<main>`. `Steady` now stands inside every list, section and block of rows on server pages.
  Measured with deliberately slow delivery: 15 in 153 opens before, 0 in 102 after. **Never put `Steady` in a file that draws a picture**
  (`src/app/api/qr`): it breaks the QR image (test 08 catches it). New server pages: use `PageMain`, and `Steady` inside lists.
- Speed: same as before 7c on the same data (Home 548 → 540 ms, Match 516 → 508, Payments 500 → 504, Teams 364 → 352).
- Help pictures: all already show the new look, none retaken.

**Polish, screen by screen (24 to 29 Dec 2026; a picture first, then the owner's GO; Live 29 Dec 2026):**
- Tablets and computers (640 px and wider): the phone's layout in the middle, 512 px wide as in the look before, with plain space on both
  sides. One rule on `.ground` in `globals.css`, so every screen with a photo has it. The owner said no to a computer layout with a photo
  panel, side menu and two columns. Phones are unchanged; Admin's wide lists stay wide.
- Home: "Next Match" (strip and ticket) only for a match still to be played: a later day, or today until its costs are shared
  (`isScheduled` in `shared/teams.ts`). Nothing scheduled: neither shows, and the strip has no "Last Match" either. A match shared today is
  the Last Match at once.
- Home's settled line: "₹1,044 of ₹1,044 settled" and "100%". It was worked out from payments alone (money paid upfront was missed); now it is
  the player's share minus what's left to pay (`homeSummary` in `shared/teams.ts`, so the app has it too). Never 100% while anything is left.
- Headings, every screen: the name is medium weight, not thin (`PHOTO_TITLE`; big amounts stay thin). A short label above it is in capitals
  (`PHOTO_LABEL`, or `label` on `PhotoPage`, `PlainPage`, `AdminPage`); names, dates, counts and sentences stay as written (`PHOTO_LINE`, `line`).
- Teams: a card says "12 Players", then the role in a grey pill (`Chip tone="plain"`).
- Help's pictures: all 10 retaken on 29 Dec 2026, after the polish; two steps reworded to match the screens. Each has a night one too
  (`<id>-night.webp`): `GuidePicture` shows the one for Day or Night, on Help and the welcome slides (owner, 29 Dec 2026).
- Sliding tabs by day, every screen: a blue-grey pressed-in track (`--tabs`), white lens. Night is unchanged.
- Team: "What each stage means" stands beside the first heading of the match list ("Open" is new; else "Settled" or "Paid & Done"), not under it.
- Verified is a green seal beside the name (`VerifiedBadge`, `Seal`; `--seal`), in Squad and Team Profile. The second line is the role and player type,
  or "Not verified yet". Team Profile has the same rows; the captain also sees "Batter | masked number", Last seen on its own line, and Invite below.
- The player's card (`PlayerCard`): the stadium, his photo, name with the seal, Form on the accent color with a ring for the share paid on time, three
  facts, a small close button. Same card from Squad, Team Profile, Match and Payments.
- No black "New Match" on Home or Team: the + does it, and on a page of a team he runs it goes straight to that team (`TabBar`). Team's one main
  button is Remind; nothing owed, no button.
- Pop-ups and sheets open with `openDialog` (`src/components/openDialog.ts`): the first line no longer gets the gold outline. The "…" menu has the logo,
  a large name and a line under it (`MoreMenu badge line`).
- Match: the ground on its own line; the state's pill has an ⓘ with all four states (`matchStates`, this match's marked); "1 waived ⓘ" above the list
  (`ListHeading`, shared with Team's stage line); photo, name and amount start on the same line; "Scorecard" is **Cost Split**; its link is "Understand the
  Split Better".
- Separator everywhere (website, PDF, app): " | ", never a middle dot. The dots that hide numbers and UPI IDs stay.
- Profile: player type and Form on their own lines, the photo 79 px and level with the name. The flame says "Last 23 matches paid on time" (`streakText`,
  shared with the player's card and the app).
- Player's card: one line about paying on time (`streakText`, else the percentage) and "Last played 24 Dec" (`lastPlayed`, this team's matches only).
- Match: "Shared among 3 of 4" only on costs that don't open (drafts); Squad says "2 of 10 players have paid", then who collects, then the same
  "11 Players ... 1 waived ⓘ" heading as Who Owes.
- Home's match tickets: teams, ground, "24 December, Thursday" (`dayAndWeekday`), "Players : 4", a tick after "Paid". Backgrounds: the
  team's logo or initials on Next Match (`.ticket-team`, `TeamMark`), bat and stumps on Last Match (`.ticket-bat`). Tickets elsewhere stay plain.
- Paying and collecting (owner, 25 Dec 2026):
  - Add a Cost: "What was it for?" is at the top, the amount and the pad under it, on one screen. Nothing is picked for a new cost; Next waits for both.
  - "Slide to Share Dues": the slide is the confirmation, no pop-up. A mouse click or the keyboard still asks (`ConfirmSubmit slide`).
  - "Payment sent": the owner's own ball picture (`ball.webp`, background cut away, no filter, the same by day and night) beside the amount,
    a plain sky instead of a photo, then `PaymentSteps` (Sent, In Review, Paid).
  - Match, my dues In Review: the bar is laid out like the "You Owe" bar, the amount on the right.
  - Collect: cash has its own words and ⓘ (`cashInReview`); every ticket names its match (`matchesInReview` in `shared/dues-by-match.ts`, worked
    out from `team_open_dues`). History is a section under the payments to check (3, then 10 more at a time), then Disputes; its tab is gone.
  - `ReviewActions`: "Approving…" at once, the rest fades, then "Approved, Rahul is told" for 1.6 s before the payment leaves the list.
  - `SubmitButton` and the other save buttons show a turning ring (`Pending`); of two buttons in one form only the pressed one turns.
- Payment signs (owner, 25 Dec 2026): a tick, a clock and a cross in a solid circle (`PaidIcon`, `ReviewIcon`, `NotReceivedIcon`) for Paid, In
  Review and Not received. They were umpire's signals, which nobody could read at that size.
- Colors (owner, 25 Dec 2026, after feedback): Live's black and white on the new layout. Ticket sides and open headings are charcoal by day
  (softer than the black main button) and steel at night; team initials black / steel; night is near-black (`#06080b`), not navy. Green only means
  paid, gold In Review, red a problem. Photos unchanged. To go back, change the tokens in `globals.css` (three places) only.
- Opened headings (`.fold`) are black by day, steel at night, on every page (owner, 25 Dec 2026).
- Home (owner, 25 Dec 2026): the date under "CricSplit" in the top row; "Good Morning," (thin) and the name on its own line (bold, 29 px), India time
  (`homeGreeting`); then "Your players owe" and a slightly smaller amount. The photo slides down with the extra line.
- Team: the logo is level with the first line of the name; "You're Captain & Treasurer"; players see "Captain : Name" and, if there is one, "Treasurer : Name" under it;
  those two see "You're ..." and the other one's name. Profile: "Form : (B) Good", where "Good" is a link to What Form Means (no ⓘ); so is Home's "Your Form". Matches: an Archived section.
- Settled / Paid & done and Archived are piles of tickets (`MatchStack`, owner, 26 Dec 2026): two peek out below; swipe left = next older match,
  right = back, round and round; "1 of 5 ⓘ" and "See All 5" (a list) under it; the front one nudges once per phone (`cs-stack-seen`). Open matches
  stay a list. The tickets (`ticket-lines`) have a cricket ground in fine lines, "Total Match Cost : ₹" and "Your Share : ₹" with a tick that says
  Paid / Reduced, Paid / Waived (`shared/ticket-share.ts`) when tapped, or under a mouse.
- A UPI payment the captain records keeps the app only as his typed note: `recordedApp` shows "Google Pay" once instead of "UPI ... Google Pay".
- Outline buttons under a mouse turn `--color-hover`, clearly darker than the page (26 Dec 2026: they melted into it by day); Delete Account turns light red.
- Disputes (Payments) and Your Reports are step by step (`ReportSteps`, owner, 27 Dec 2026): who reported what, then CricSplit's answer; a gold ring while
  it's being checked. Words from `reportAbout` and `reportOutcome` in `shared/reports.ts`. The match(es) are rows to tap (`report_matches`,
  SQL `20261227120000`; without it the page works, with no rows).
- Photos and logos from an iPhone are saved as JPG (Safari can't make WebP and quietly gives a large PNG); see-through logos stay PNG: `photoFile` in
  `src/lib/image.ts` (27 Dec 2026).
- Fast as CricSplit grows (28 Dec 2026): the Team page brings every open match and the newest 12 tickets of each pile; older ones come 24 at a time
  while swiping or with "Show Older" (`older-tickets.tsx`). Lists ask for the player's own teams (`onlyTeams` in `shared/batches.ts`), and long
  id lists go in groups of 20 (Supabase cuts an answer at 1,000 rows without saying so). SQL `20261228090000_sums_per_team.sql`: the sums read one
  team, not all; it also works with the older website.
- Owner, 28 Dec 2026: cards have one thin border (`--card-edge`; the light line inside it looked like a second one). "Start a New Team" sits left of the
  bell (`lead` in `GroundHead`). A new photo or logo: the window stays until it's done (Saving, Updated, or Not Saved with Try Again; `CropDialog`).
  A photo opens large when tapped (`PhotoView`): your own on Profile with Remove and Change Photo, a teammate's on his player card.
- React #418 on `/teams`, 26 in 240 slow opens, from the new "Start a New Team" button; 0 in 240 after `HeadLink` (28 Dec 2026). A button passed to
  `GroundHead` must be a client component given plain words, not a `<Link>` with an icon and text built on the server.
- Login: Cloudflare's bot check (about 1.6 MB) loads when the number box is used, not when the page opens (`start` in `BotCheck`, 28 Dec 2026).
- Log in: the code screen comes at once and says "Sending your code to WhatsApp", then "Code sent"; a refusal goes back to the number with the
  reason. Tapping the number box also wakes the code sender (`GET /api/auth/send-sms`, 28 Dec 2026).
- Empty screens (28 Dec 2026): with no teams, Home and Teams show one "Start a New Team" button in the box (`NoTeams`); the link and the
  header button come back with the first team. Home says nothing under ₹0. "Collected" is a dash until something is owed (`anythingOwed`).
- Who's Playing: In / Maybe / Out change on the tap, before the save; not saved = the button goes back with the reason (`onResult` in
  `ActionForm`). Money buttons keep waiting for the server on purpose (owner, 28 Dec 2026).
- Movement between screens (`PageMotion`, 28 Dec 2026): tabs fade (the browser's View Transitions, waiting at most 180 ms, else a plain fade-in);
  opening slides in from the right and our back arrow the other way (CSS on `.app-root`, only once the page has arrived). None for the phone's
  own back swipe or "Reduce motion". Pages with a pinned bottom button only fade. Next's `viewTransition` switch isn't used: not for production in 15.
- Opened pages stayed scrolled where the last one was: `GroundPreload` sits in a hidden box now (28 Dec 2026; why is in the file).
- Save once (28 Dec 2026, SQL `20261228190000_save_once.sql`): costs, recorded payments and pay-backs send the form's own number
  (`useSaveKey`, `ActionForm once`, header `x-save-key`); the same number again gets the first save back. A new money form that adds something should
  use it too. A dropped connection never says "wasn't saved" any more (`UNSURE`, `UNSURE_SAFE` in `shared/errors.ts`).
- The opening from the Home Screen icon (28 Dec 2026): everything lands by 1.1 s, Home is asked for at 1.6 s (was 2.7). The iPhone launch pictures
  match the near-black night again. Admin → Speed also shows when Home was asked for and when it was visible (the admin's own phone only).
- Saving says so at once (owner, 28 Dec 2026: he slid twice). `SlideSubmit`: slid = dark with a spinner, saved = green with a tick ("Dues Shared",
  "Payment Sent"), then the next page. The action returns `{ ok, to }` instead of redirecting, with no `revalidatePath`; `ActionForm` opens `to`, then
  refreshes the rest. Recording a payment or pay-back: `ConfirmSpec.done` shows a tick in the box for 2 s, and the record form is empty afterwards (it
  stayed filled in, so a second tap could record the money twice). The button's tick stays 1 s before
  the next page is asked for. The ball's shadow is a box-shadow: iPhones showed the drop-shadow as a square, and a wider gradient let the page slide sideways.
- "Who paid for it?" (29 Dec 2026, `shared/payers.ts`): when the captain or treasurer adding a cost isn't playing, the form asks instead of showing the
  first player and saving the captain. A captain or treasurer who isn't playing can still be chosen, marked "not playing". Repeat last match unchanged.
- Who paid, on the payer's own screen (29 Dec 2026): "Paid by you", "You paid ₹3 for it, so the team pays you back.", "You pay all of it" (`shared/split-explain.ts`).
  Others read the name; so do the statement PDF, the match history and the lists, where the reader is "Name (You)".
- React #418 once more, on `/admin`, in GitHub's slow round (run 51571751906, 24 Dec): the Overview's six tiles and the strip had no `Steady`; added.
  Not reproduced here (0 in 250 slow opens before the change, 0 in 250 after), so the cause isn't proven. If it comes back, look at `/admin` again.

- Paid counts include whoever collects, when he has a share (owner, 29 Dec 2026, SQL `20261229120000_count_the_collector.sql`): "3 of 11 paid", and
  Home says "Everyone paid" once all have (`paidCount` in `shared/matches.ts`). A waived player has no share, so he isn't counted.

- Match, a player who paid upfront (owner, 29 Dec 2026, SQL `20261229150000_match_paybacks.sql`): his row and My Share show only a sign, a clock with
  "To Get ₹30" or a tick with "Paid Back" ("Settled" if it went to his other dues); under it, open at first for now (a tap closes it): what he paid, his share, and each pay-back with its
  day and mode (`PayBack.tsx`, words in `shared/pay-back.ts`). Teammates don't see the mode. Whoever collects: "he keeps ₹30 from what players pay". Without the SQL the
  old sum shows. Opening it moves nothing sideways (test 51 measures every box, 320 to 1280 px). "Match ID : M-...", "Team ID : T-...".

**Owner's answers, 23 Dec 2026:** the + is a separate round button on the right of the bottom bar (same menu, same people);
team logos stay rounded squares (the design draws circles), and team
initials are green by day and cobalt blue at night (black and steel since 25 Dec); the bottom bar keeps showing on inner pages and still slims while scrolling.

## Screens, pages and photos

| Design screen | App page (`src/app/...`) | Photo at the top |
|---|---|---|
| login | `page.tsx` (front), `login` | aerial |
| home, homecap | `dashboard` | stadium, with the moving sky |
| match, draft, capmatch, table | `matches/[id]` | stumps (table: none) |
| cost | `matches/[id]/expenses/new`, `expenses/[expenseId]` | none |
| pay | `teams/[id]/pay` | crease; "payment sent" has a plain sky and the ball beside the amount |
| teams | `teams/(tab)` | rope |
| team | `teams/[id]` | aerial |
| squad | `teams/[id]/players` | none |
| newmatch | `teams/[id]/matches/new`, `new`, `matches/[id]/edit` | coin |
| newteam | `teams/new` | aerial |
| collect | `teams/[id]/payments` | bails |
| payments | `payments` | bails |
| ask, answer | `teams/[id]/playing/new`, `playing/[id]` | coin |
| profile | `profile/(tab)` | rope |
| inbox | `notifications`, `activity` | none |
| help | `help` | none |
| admin | `admin` | aerial |
| adm-players, -teams, -matches, -act, -msg, -ann | `admin/players`, `teams`, `matches`, `activity`, `messages`, `announcements` | none |
| adm-queue | `admin/reports`, `admin/team-requests`, `admin/logins` | none |
| adm-switches | the switches on the Admin pages today | none |

**Not drawn yet.** Give them the same style and show the owner before building: Welcome (`welcome`, with the grass at the
bottom), number check (`verify-phone`, `profile/number`), `email-check`, `bot-check`, `on-hold`, `join/[code]`, `check/[code]`,
`report`, `profile/logins`, `profile/reports`, `profile/delete`, `terms`, `privacy`, `licences`, loading and error pages.

## The owner's decisions

**Cricket and pictures**
- Photo-quality cricket: few and large, never behind busy text. No cartoon icons. No jerseys. No scattered red balls:
  the ball appears only on "payment sent".
- The bat is a traditional shape (not a short-blade "Mongoose").
- Team logos and player circles stay as they are today: uploaded picture, or initials.
- Cricket objects have a job: a match is a **ticket**, costs are a **scorecard**, and a payment's status has a sign:
  a tick = Paid, a clock = In Review, a cross = Not received, none = not paid.
- The stadium must not fill the first screen: the scoreboard strip and the main button show without scrolling.

**Color** (the accents and night surfaces below were replaced on 25 Dec 2026: see "Colors" in "Polish, screen by screen")
- Light: solid pitch green (`#13615a` to `#0c403d`, white text) for ticket date sides and open section headings.
- Dark: **cobalt blue** (`#3a63c4` to `#27459a`, white text) in the same places. He rejected green there. Cards are clearly
  lighter than the background (`#2b4059` to `#24364b`, thin light edge) because they used to blend in.
- Light mode: no dark outline around an open section.
- Still green in dark mode, because it carries meaning: grass, on switches, Form A and B, "paid" and "all clear".
- Form badges, both modes: A+ `#e2ae34` (dark text), A `#0a7a4d`, B `#1f8a7e`, C `#b86e0a`, D `#c9531c`, E `#c2352a`.
- QR code: always black on white.

**Layout and words**
- Labels, headings, tabs and buttons in Title Case ("Next Match", "My Teams"); "vs" stays small. Full sentences stay normal.
- Two or three choices = the sliding glass tabs (as on Match). Longer filter lists = pills. The second filter in Admin
  Reports stays as pills, because two rows of identical tabs were confusing.
- "How did you pay?": six choices, two rows of three, full width.
- Notes such as "Looks wrong? Ask ..." are centered.
- Scorecard: a separator line between costs. The player pop-up must stand out from the page in light mode.
- Home, and Welcome and log in, end on mown grass with the full boundary rope. No text on the grass.
- One clear main action per screen: black button in light, white in dark.

**Profile**
- Each row has an icon in a soft rounded square, from `src/components/icons.tsx`: Your Details person, Login Details lock,
  Appearance sun, What Form Means chart, Help question mark, Support envelope, Privacy shield, Terms document,
  Your Logins phone, Your Reports alert triangle, Admin grid.
- Opening a section colors its heading, turns the arrow, closes the other open section, and slides the heading to the top.
  Team Profile and Help work the same way.

**Movement**
- Movement in the sky on Home only: clouds drift for about 45 s and then rest; a small flock of birds by day; faint stars, a
  small moon and one shooting star per visit by night. Nothing moves with "reduce motion" on.
- No rain, lightning or fireworks.

**Glass**
- Bending glass works only in Chrome-type browsers. iPhone and others get frosted glass (`backdrop-filter`). With "reduce
  transparency" on, use a solid surface. Text on glass must stay easy to read.

## Where the design is only a sample: keep the app's behavior

- Names, amounts, dates, the QR pattern and who has paid: all made up. Use real data.
- A toast such as "Report form" stands for the app's real page or form. Keep that page and all its fields.
- Never remove a feature, warning, error message, loading state or empty state because the design doesn't show it.
- Profile: keep the app's rules for who sees a number, UPI ID or email. The UPI ID field stays editable.
- Paying is by QR only, never by opening a UPI app with the payment filled in.
- The design's two extras ("Owes Money" in Admin Players, the live preview of an announcement) were added in 7a with his OK.
- No database changes are expected. If one seems needed, stop and ask.

## Speed

- Pictures are already small (9 to 65 KB each). Serve each one with a long cache and load only the current mode's version.
- Load the top photo first. Load the grass only when the person scrolls near it. Birds, clouds and the shooting star come
  after the page is usable.
- Don't add an animation library: CSS is enough. The bending-glass filter is drawn once per size, not on every frame.
- The app already has the Urbanist font and the ₹ sign font. Don't add them twice.

## Not tested yet

The design was checked in Chrome at 360 to 1100 px wide. It was not checked on a real iPhone: ask the owner to look at the
moving sky and the glass on his after groups 1 and 2.
