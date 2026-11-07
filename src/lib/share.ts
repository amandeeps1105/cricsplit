import { APP } from "@/config/app";
import { formatRupees } from "@/lib/money/split";
import { longDate, matchTitle } from "@/lib/format";

/** The message the treasurer posts in the team's WhatsApp group after a match. */
export function matchShareText(opts: {
  teamName: string;
  match: { opponent: string | null; match_date: string };
  totalPaise: number;
  lines: { name: string; amountPaise: number; note?: string }[];
  treasurerName?: string;
  treasurerUpi?: string | null;
}) {
  const { teamName, match, totalPaise, lines } = opts;
  const rows = lines
    .slice()
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name))
    .map((l) => `${l.name}: ${l.amountPaise > 0 ? formatRupees(l.amountPaise) : "₹0"}${l.note ? ` (${l.note})` : ""}`);
  const pay = opts.treasurerUpi
    ? `Pay ${opts.treasurerName ?? "the treasurer"} on UPI: ${opts.treasurerUpi}`
    : `Pay ${opts.treasurerName ?? "the treasurer"}`;
  return [
    `🏏 ${teamName} ${matchTitle(match)}, ${longDate(match.match_date)}`,
    `Total ${formatRupees(totalPaise)}`,
    "",
    ...rows,
    "",
    pay,
    `Check your dues and mark it paid: ${APP.url}/dashboard`,
  ].join("\n");
}

export function reminderText(opts: { name: string; teamName: string; amountPaise: number }) {
  return [
    `Hi ${opts.name.split(" ")[0]}, a reminder from ${opts.teamName}: you have ${formatRupees(opts.amountPaise)} pending for cricket.`,
    `See the details and mark it paid here: ${APP.url}/dashboard`,
  ].join("\n");
}

export function waLink(text: string, phoneDigits?: string | null) {
  const base = phoneDigits ? `https://wa.me/${phoneDigits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
