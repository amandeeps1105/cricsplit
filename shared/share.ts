import { formatRupees } from "./money/split";
import { clockTime } from "./availability";
import { longDate, matchTitle, shortDateTime } from "./format";

/**
 * WhatsApp message texts, the same on the website and in the app. `site` is the
 * website address the links point to (cricsplit.com, or beta.cricsplit.com on Beta).
 */

/** The message the treasurer posts in the team's WhatsApp group after a match. */
export function matchShareText(site: string, opts: {
  teamName: string;
  match: { opponent: string | null; match_date: string };
  totalPaise: number;
  lines: { name: string; amountPaise: number; note?: string }[];
  treasurerName?: string;
  /** Team id, for the pay link. UPI IDs are private, so the message links to the Pay screen instead. */
  teamId: string;
}) {
  const { teamName, match, totalPaise, lines } = opts;
  const rows = lines
    .slice()
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name))
    .map((l) => `${l.name}: ${l.amountPaise > 0 ? formatRupees(l.amountPaise) : "₹0"}${l.note ? ` (${l.note})` : ""}`);
  const pay = `Pay ${opts.treasurerName ?? "the treasurer"} in one tap: ${site}/teams/${opts.teamId}/pay`;
  return [
    `🏏 ${teamName} ${matchTitle(match)}, ${longDate(match.match_date)}`,
    `Total ${formatRupees(totalPaise)}`,
    "",
    ...rows,
    "",
    pay,
  ].join("\n");
}

/** Group reminder for one match: only the players who still owe for it (not those already In Review). */
export function matchReminderText(site: string, opts: {
  teamName: string;
  match: { opponent: string | null; match_date: string };
  unpaid: { name: string; leftPaise: number }[];
  collectorName?: string;
  teamId: string;
}) {
  return [
    `🏏 Reminder: ${opts.teamName} ${matchTitle(opts.match)}, ${longDate(opts.match.match_date)}`,
    "Still to pay:",
    ...opts.unpaid.map((u) => `${u.name}: ${formatRupees(u.leftPaise)}`),
    "",
    `Pay ${opts.collectorName ?? "the treasurer"} in one tap: ${site}/teams/${opts.teamId}/pay`,
  ].join("\n");
}

export function reminderText(site: string, opts: { name: string; teamName: string; amountPaise: number }) {
  return [
    `Hi ${opts.name.split(" ")[0]}, a reminder from ${opts.teamName}: you have ${formatRupees(opts.amountPaise)} pending for cricket.`,
    `See the details and mark it paid here: ${site}/dashboard`,
  ].join("\n");
}

export function waLink(text: string, phoneDigits?: string | null) {
  const base = phoneDigits ? `https://wa.me/${phoneDigits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp invite the captain sends to a player who hasn't registered yet. */
/**
 * Asking a player to add his UPI ID (4 Dec 2026): a treasurer needs one, because players pay him by it.
 * Sent by the captain from the player's card, or the team page when his treasurer has none.
 */
export function upiReminderText(site: string, opts: { name: string; teamName: string; captainName?: string | null }) {
  const who = opts.captainName ? opts.captainName.split(" ")[0] : "Your captain";
  return [
    `Hi ${opts.name.split(" ")[0]}, ${who} wants you to collect the money for ${opts.teamName} on CricSplit 🏏`,
    "Please add your UPI ID in Profile so players can pay you:",
    `${site}/profile#details`,
  ].join("\n");
}

/** What the captain posts in the team's WhatsApp group with the join link (W27). */
export function joinLinkText(site: string, opts: { teamName: string; code: string }) {
  return [
    `🏏 Join ${opts.teamName} on CricSplit, where we split our match costs.`,
    "Open the link, log in with your mobile number and tap Ask to join:",
    joinLinkUrl(site, opts.code),
  ].join("\n");
}

/** What the captain posts in the team's WhatsApp group to ask who's playing (W28). Only the team can open the link. */
export function availabilityText(site: string, opts: {
  teamName: string; opponent: string; venue: string; matchDate: string; startTime: string; replyBy: string; id: string;
}) {
  return [
    `🏏 Who's playing? ${opts.teamName} vs ${opts.opponent}`,
    `${longDate(opts.matchDate)}, ${clockTime(opts.startTime)} at ${opts.venue}`,
    `Tap In, Out or Maybe by ${shortDateTime(opts.replyBy)}:`,
    `${site}/playing/${opts.id}`,
  ].join("\n");
}

export const joinLinkUrl = (site: string, code: string) => `${site}/join/${code}`;

export function inviteText(site: string, opts: { name: string; teamName: string; captainName?: string | null }) {
  const who = opts.captainName ? opts.captainName.split(" ")[0] : "Your captain";
  return [
    `Hi ${opts.name.split(" ")[0]}, ${who} added you to ${opts.teamName} on CricSplit 🏏`,
    "It shows your match fees and lets you pay the team by UPI.",
    `Log in with this mobile number to join: ${site}`,
  ].join("\n");
}
