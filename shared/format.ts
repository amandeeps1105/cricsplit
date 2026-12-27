const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dateLongFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** "12 Nov" from "2026-11-12" */
export function shortDate(isoDate: string) {
  return dateFmt.format(new Date(isoDate + "T12:00:00+05:30"));
}

/** "27 Nov" from a timestamp (the day in India). */
export function shortDay(iso: string) {
  return dateFmt.format(new Date(iso));
}

const dayMonthFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" });

/** "24 December, Thursday" (Home's match tickets: owner, 25 Dec 2026). */
export function dayAndWeekday(isoDate: string) {
  const d = new Date(isoDate + "T12:00:00+05:30");
  return `${dayMonthFmt.format(d)}, ${weekdayFmt.format(d)}`;
}

/** "Thu 12 Nov 2026" */
export function longDate(isoDate: string) {
  const parts = Object.fromEntries(
    dateLongFmt.formatToParts(new Date(isoDate + "T12:00:00+05:30")).map((p) => [p.type, p.value]),
  );
  return `${parts.weekday} ${parts.day} ${parts.month} ${parts.year}`;
}

/** Today in India as YYYY-MM-DD. */
export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** "919876543210" -> "+91 98765 43210" */
export function formatPhone(digits: string) {
  return digits.length === 12 && digits.startsWith("91")
    ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
    : `+${digits}`;
}

/** "919876543210" -> "+91 ••••• •3210" (how numbers are shown to anyone but their owner). */
export function maskPhone(digits: string | null | undefined) {
  if (!digits) return "";
  if (digits.includes("•")) return digits; // already masked by the database
  const cc = digits.length > 10 ? digits.slice(0, digits.length - 10) : "";
  return `${cc ? `+${cc} ` : ""}••••• •${digits.slice(-4)}`;
}

export function matchTitle(m: { opponent: string | null }) {
  return m.opponent ? `vs ${m.opponent}` : "Match";
}

const dateTimeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** "8 Nov, 1:24 pm" from a timestamp. */
export function shortDateTime(iso: string) {
  return dateTimeFmt.format(new Date(iso));
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** "1:24 pm" from a timestamp. */
export function clockTime(iso: string) {
  return timeFmt.format(new Date(iso));
}

const barDateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" });

/** Home's top line, India time: "Friday, 25 December" and "Good Morning" (4 am to noon), "Good Afternoon" (to 5 pm), "Good Evening". */
export function homeGreeting(now = new Date()) {
  const p = Object.fromEntries(barDateFmt.formatToParts(now).map((x) => [x.type, x.value]));
  const h = Number(hourFmt.format(now));
  return { date: `${p.weekday}, ${p.day} ${p.month}`, hello: h >= 4 && h < 12 ? "Good Morning" : h >= 12 && h < 17 ? "Good Afternoon" : "Good Evening" };
}
