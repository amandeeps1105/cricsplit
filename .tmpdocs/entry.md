- **15:10 (`90f06ba`): payment WhatsApp messages, UPI pay-back screenshot, advance switch, new match PDF, Back keeps
  your place (W11).** SQL `20261211100000_advance_switch_and_payback_screenshot.sql` on Live (`cricsplit`) by the owner
  before the ship (confirmed with a read-only check). Owner's real ₹1 Google Pay payment on Beta (screenshot, approved,
  "payment approved" WhatsApp sent). App part waits for 0.5.3 (`docs/APP-ROUND.md` 4v).
  - **WhatsApp when a captain/treasurer records a payment:** `cricsplit_payment_recorded` (UPI/cash, the match(es) it
    cleared, balance left); pay-backs `cricsplit_money_sent` (cash) and `cricsplit_money_sent_screenshot` (UPI, the
    captain's screenshot as the picture). Recordings from the app send none until 0.5.3.
  - **A UPI pay-back needs the screenshot** (database rule); the form says it goes to the player on WhatsApp (owner agreed
    it may show the captain's UPI ID). Privacy notice dated 11 Dec 2026, Help updated.
  - **Admin switch "Players can pay in advance"** (off): no recorded payment or "I've paid" above what's owed now.
  - **Match PDF:** logo, details stacked one below another, money card with progress bar, shaded rows, coloured tags.
  - **Back arrows keep your place** (Profile → Help → back no longer lands at the top; team → match → back too).
  - Known after the ship: Beta's first `money_sent` failed at Meta ("Number of parameters does not match"); being checked
    against the approved template.
  - Live check: Production READY on `90f06ba`; home and login load; no Vercel runtime errors.
