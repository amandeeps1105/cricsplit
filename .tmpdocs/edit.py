import sys
p=sys.argv[1]; s=open(p).read()
def sub(old,new):
    global s
    assert old in s, old[:60]; s=s.replace(old,new,1)
sub("Last updated: 11 Dec 2026, 12:45 (`beta` at `90f06ba`: payment messages, advance switch, new PDF, Back keeps place; not Live yet).",
    "Last updated: 11 Dec 2026, 15:20 (shipped `90f06ba`: payment messages, advance switch, new PDF, Back keeps place).")
sub("payment recorded (approved 11 Dec), money sent + money sent with screenshot (in review 11 Dec) |",
    "payment recorded, money sent, money sent with screenshot, match owed (all approved 11 Dec) |")
start=s.index("- **Live (`main`) runs `cd8ce64`**")
end=s.index("- **App:** CricSplit Beta **0.5.2**")
s=s[:start]+"""- **Live (`main`) runs `90f06ba`** (11 Dec 15:10: WhatsApp after a recorded payment / pay-back, UPI pay-back needs the
  screenshot, Admin switch "Players can pay in advance" (off), new match PDF, back arrows keep your place). Details in
  CricSplit-SHIPPED-HISTORY. **Check:** Beta's first `money_sent` failed at Meta ("Number of parameters does not match"):
  compare the approved template with `src/lib/payment-messages.ts`.
- **`beta` runs `ad10f50`, not Live yet** (`docs/NEXT-BUILDS.md` W12–W14): Pay back waits until the collector holds
  enough (plus "Pay from my own pocket"); upfront covers its own match first (fixes wrong "paid on" dates); Dues filter by
  match; pay-back card says which match; WhatsApp `cricsplit_match_owed` at finalizing to the player the team owes.
  **Before "ship it":** SQL `20261211120000_upfront_covers_own_match.sql`, then
  `20261211140000_dues_by_match_and_owed_message.sql`, on `cricsplit-beta`, then `cricsplit`. No paying change.
"""+s[end:]
sub("W5 (4n, 4p), of 10–11 Dec's W6–W10 (4q–4u) and of W11 (4v: record through `/api/v1/payments/record`, required UPI\n  pay-back screenshot, advance switch).",
    "W5 (4n, 4p), of 10–11 Dec's W6–W10 (4q–4u), of W11 (4v: record through `/api/v1/payments/record`, required UPI\n  pay-back screenshot, advance switch) and W12–W14 (4w, 4x).")
sub("`docs/APP-ROUND.md` (4n–4v, keyboard)","`docs/APP-ROUND.md` (4n–4x, keyboard)")
sub("(4n–4v added 6–11 Dec)","(4n–4x added 6–11 Dec)")
open(p,'w').write(s)
