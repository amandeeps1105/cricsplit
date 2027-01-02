export type UpiPayment = {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  note: string;
  /** This payment's CricSplit reference ("CS-7K2Q9A"), put at the start of the note (payNote does this already). */
  payRef?: string | null;
};

/** A match the player still owes for, oldest first, with what's left on it (from `my_open_matches`). */
export type OpenMatch = { opponent: string | null; match_date: string; left_paise: number };

/** The matches a payment of this amount clears, oldest first (part of a match counts too). */
export function matchesCovered(open: OpenMatch[], amountPaise: number): OpenMatch[] {
  const out: OpenMatch[] = [];
  let left = amountPaise;
  for (const m of open) {
    if (left <= 0) break;
    out.push(m);
    left -= m.left_paise;
  }
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Letters, digits, spaces and a few safe marks only: some UPI apps refuse anything else in a note. */
const safe = (t: string) => t.replace(/[^A-Za-z0-9 .,()-]/g, "").replace(/\s+/g, " ").trim();
/** Cut to n characters at most, at a word if possible. */
function cut(t: string, n: number) {
  if (t.length <= n) return t;
  const s = t.slice(0, n);
  const sp = s.lastIndexOf(" ");
  return (sp > n / 2 ? s.slice(0, sp) : s).trim();
}

/** "Karan Singh" -> "Karan S" (two Karans in a team). Nothing for a name in other letters: UPI apps refuse those in a note. */
function payerName(full?: string | null) {
  const words = safe(full ?? "").replace(/[.,()]/g, "").split(" ").filter(Boolean);
  if (words.length === 0) return "";
  const last = words.length > 1 ? ` ${words[words.length - 1][0].toUpperCase()}` : "";
  return words[0].slice(0, 11) + last;
}

/**
 * The UPI payment note, 50 characters at most, reference first so it's never cut off:
 * "CS-DB559E Sky Hawks v Royal Strikers 4 Nov", "CS-DB559E Sky Hawks, 3 matches", or
 * "CS-DB559E CricSplit Sky Hawks" when the payment isn't for a match (paying ahead).
 * With `payer`, his name comes second (owner, 2 Jan 2027): "CS-DB559E Karan S, Sky Hawks v Royal Strikers 4 Nov".
 */
export function payNote(opts: { payRef?: string | null; payer?: string | null; team: string; matches?: OpenMatch[] }) {
  const payer = payerName(opts.payer);
  const ref = (opts.payRef ? `${opts.payRef} ` : "") + (payer ? `${payer}, ` : "");
  const room = 50 - ref.length;
  const team = safe(opts.team);
  const ms = opts.matches ?? [];
  if (ms.length > 1) {
    const tail = `, ${ms.length} matches`;
    return ref + cut(team, room - tail.length) + tail;
  }
  if (ms.length === 1) {
    const [y, mo, d] = ms[0].match_date.split("-").map(Number);
    const date = y && mo && d ? ` ${d} ${MONTHS[mo - 1]}` : "";
    const opp = safe(ms[0].opponent ?? "");
    if (!opp) return ref + cut(team, room - date.length) + date;
    // Shorten the opponent first, then the team, so both still show.
    const fixed = date.length + 3; // " v " + date
    const teamPart = cut(team, Math.max(10, room - fixed - Math.min(opp.length, 16)));
    return ref + teamPart + " v " + cut(opp, room - fixed - teamPart.length) + date;
  }
  return ref + cut(`CricSplit ${team}`, room);
}

/** The note shown in both people's UPI apps (50 characters at most); the reference is never cut off. */
export function upiNote(note: string, payRef?: string | null) {
  if (!payRef || note.startsWith(payRef)) return note.slice(0, 50);
  return `${payRef} ${note.slice(0, 50 - payRef.length - 1).trimEnd()}`;
}

/**
 * The payment details every UPI app understands (pa, pn, am, cu, tn). The reference goes
 * only in the note: `tr` is meant for merchant accounts, and some apps refuse a personal
 * UPI ID with it.
 */
function upiQuery(opts: UpiPayment) {
  const params = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.payeeName,
    am: (opts.amountPaise / 100).toFixed(2),
    cu: "INR",
    tn: upiNote(opts.note, opts.payRef),
  });
  return params.toString().replace(/\+/g, "%20");
}

/**
 * Plain UPI payment link (NPCI deep link), drawn as the QR code the player scans in his own
 * UPI app. Never opened from CricSplit: UPI apps refuse a payment another app starts to a
 * personal UPI ID (28 Nov 2026), so the old per-app links were removed.
 */
export function upiLink(opts: UpiPayment) {
  return `upi://pay?${upiQuery(opts)}`;
}

export type Platform = "android" | "ios" | "other";

/** Android, iPhone/iPad (iPads can say "Macintosh"), or anything else. */
export function detectPlatform(ua: string, touchPoints = 0): Platform {
  if (/android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "ios";
  return "other";
}

/** UTR / UPI reference: always 12 digits. People paste it with spaces. */
export function cleanUtr(input: string) {
  return input.replace(/\D/g, "").slice(0, 12);
}

export function isValidUtr(utr: string) {
  return /^\d{12}$/.test(utr);
}

export type PayApp = "gpay" | "phonepe" | "paytm" | "cred" | "bhim" | "other_upi";

/** How a player says he paid: a UPI app, or cash. */
export const PAY_OPTIONS: { value: PayApp | "cash"; label: string }[] = [
  { value: "gpay", label: "Google Pay" },
  { value: "phonepe", label: "PhonePe" },
  { value: "paytm", label: "Paytm" },
  { value: "cred", label: "CRED" },
  { value: "other_upi", label: "Other UPI app" },
  { value: "cash", label: "Cash" },
];

/** Labels for every app a payment can name, including BHIM (no longer offered, but on old payments). */
export const PAY_APP_LABEL: Record<string, string> = { ...Object.fromEntries(PAY_OPTIONS.map((o) => [o.value, o.label])), bhim: "BHIM" };

const NOTE_APP: [RegExp, string][] = [
  [/^(google\s*pay|g\s*pay)/i, "Google Pay"], [/^phone\s*pe/i, "PhonePe"], [/^paytm/i, "Paytm"], [/^cred/i, "CRED"], [/^bhim/i, "BHIM"],
];

/**
 * A payment the captain records has no app of its own: he types it as "UPI details" ("Google Pay", "GPay 412345678901").
 * When that's all he typed, the app is how it was paid, and only what's left is a note (owner, 25 Dec 2026: it said
 * "UPI ... Google Pay"). Anything longer stays a note, word for word.
 */
export function recordedApp(p: { method: string; pay_app?: string | null; note?: string | null }): { app: string | null; note: string | null } {
  const note = p.note?.trim() || null;
  if (p.method !== "upi" || p.pay_app || !note) return { app: null, note };
  for (const [name, app] of NOTE_APP) {
    const m = note.match(name);
    if (!m) continue;
    const rest = note.slice(m[0].length).match(/^(?:$|[\s,.:;#-]+(?:(?:utr|ref|upi)\b[\s.:#-]*)?(\d{6,})?$)/i);
    if (rest) return { app, note: rest[1] ? `${isValidUtr(rest[1]) ? "UTR" : "Ref"} ${rest[1]}` : null };
  }
  return { app: null, note };
}

/** "Google Pay", "Cash", "UPI", "Forgiven", "Given up" for a payment row. */
export function paymentMethodLabel(p: { method: string; pay_app?: string | null; write_off_kind?: string | null; note?: string | null }) {
  if (p.method === "upi") return p.pay_app ? PAY_APP_LABEL[p.pay_app] ?? "UPI" : recordedApp(p).app ?? "UPI";
  if (p.method === "cash") return "Cash";
  if (p.write_off_kind === "forgive") return "Forgiven";
  if (p.write_off_kind === "give_up") return "Given up";
  return "Write-off";
}
