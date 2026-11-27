export type UpiPayment = {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  note: string;
  /** This payment's CricSplit reference ("CS-7K2Q9A"), added to the end of the note. */
  payRef?: string | null;
};

/** The note shown in both people's UPI apps (50 characters at most); the reference is never cut off. */
export function upiNote(note: string, payRef?: string | null) {
  if (!payRef) return note.slice(0, 50);
  return `${note.slice(0, 50 - payRef.length - 1).trimEnd()} ${payRef}`;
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

/** UPI apps that can be opened directly, so the phone's default app doesn't matter. */
export const UPI_APPS: { id: PayApp; label: string; android: string; ios: string | null }[] = [
  { id: "gpay", label: "Google Pay", android: "com.google.android.apps.nbu.paisa.user", ios: "gpay://upi/pay" },
  { id: "phonepe", label: "PhonePe", android: "com.phonepe.app", ios: "phonepe://pay" },
  { id: "paytm", label: "Paytm", android: "net.one97.paytm", ios: "paytmmp://pay" },
  { id: "cred", label: "CRED", android: "com.dreamplug.androidapp", ios: "credpay://upi/pay" },
  { id: "bhim", label: "BHIM", android: "in.org.npci.upiapp", ios: null },
];

/** Which UPI apps can be offered on this phone (BHIM has no reliable iPhone link). */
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
  { value: "bhim", label: "BHIM" },
  { value: "other_upi", label: "Other UPI app" },
  { value: "cash", label: "Cash" },
];

export const PAY_APP_LABEL: Record<string, string> = Object.fromEntries(PAY_OPTIONS.map((o) => [o.value, o.label]));

/** "Google Pay", "Cash", "UPI", "Forgiven", "Given up" for a payment row. */
export function paymentMethodLabel(p: { method: string; pay_app?: string | null; write_off_kind?: string | null }) {
  if (p.method === "upi") return p.pay_app ? PAY_APP_LABEL[p.pay_app] ?? "UPI" : "UPI";
  if (p.method === "cash") return "Cash";
  if (p.write_off_kind === "forgive") return "Forgiven";
  if (p.write_off_kind === "give_up") return "Given up";
  return "Write-off";
}
