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

/**
 * The UPI payment note, 50 characters at most, reference first so it's never cut off:
 * "CS-DB559E Sky Hawks v Royal Strikers 4 Nov", "CS-DB559E Sky Hawks, 3 matches", or
 * "CS-DB559E CricSplit Sky Hawks" when the payment isn't for a match (paying ahead).
 */
export function payNote(opts: { payRef?: string | null; team: string; matches?: OpenMatch[] }) {
  const ref = opts.payRef ? `${opts.payRef} ` : "";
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
 * Plain UPI payment link (NPCI deep link). The phone decides which app opens it,
 * which is often WhatsApp, so the Pay screen prefers the per-app links below.
 */
export function upiLink(opts: UpiPayment) {
  return `upi://pay?${upiQuery(opts)}`;
}

export type Platform = "android" | "ios" | "other";

/**
 * UPI apps that can be opened directly, so the phone's default app doesn't matter. BHIM was
 * dropped 27 Nov 2026 (no reliable iPhone link); old payments still say "BHIM".
 */
export const UPI_APPS: { id: PayApp; label: string; android: string; ios: string | null }[] = [
  { id: "gpay", label: "Google Pay", android: "com.google.android.apps.nbu.paisa.user", ios: "gpay://upi/pay" },
  { id: "phonepe", label: "PhonePe", android: "com.phonepe.app", ios: "phonepe://pay" },
  { id: "paytm", label: "Paytm", android: "net.one97.paytm", ios: "paytmmp://pay" },
  { id: "cred", label: "CRED", android: "com.dreamplug.androidapp", ios: "credpay://upi/pay" },
];

/** Which UPI apps can be offered on this phone (an app without an iPhone link is left out there). */
export function appsFor(platform: Platform) {
  return platform === "ios" ? UPI_APPS.filter((a) => a.ios) : UPI_APPS;
}

/**
 * A link that opens one particular UPI app with everything filled in.
 * Android: an intent naming the app; if it isn't installed, Chrome goes to `fallbackUrl`
 * (our own page) instead of the Play Store. iPhone: the app's own link.
 */
export function appPayLink(app: PayApp, platform: Platform, opts: UpiPayment, fallbackUrl?: string) {
  const a = UPI_APPS.find((x) => x.id === app);
  const q = upiQuery(opts);
  if (!a) return `upi://pay?${q}`;
  if (platform === "android") {
    const fallback = fallbackUrl ? `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};` : "";
    return `intent://pay?${q}#Intent;scheme=upi;package=${a.android};${fallback}end`;
  }
  if (platform === "ios" && a.ios) return `${a.ios}?${q}`;
  return `upi://pay?${q}`;
}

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

/** "Google Pay", "Cash", "UPI", "Forgiven", "Given up" for a payment row. */
export function paymentMethodLabel(p: { method: string; pay_app?: string | null; write_off_kind?: string | null }) {
  if (p.method === "upi") return p.pay_app ? PAY_APP_LABEL[p.pay_app] ?? "UPI" : "UPI";
  if (p.method === "cash") return "Cash";
  if (p.write_off_kind === "forgive") return "Forgiven";
  if (p.write_off_kind === "give_up") return "Given up";
  return "Write-off";
}
