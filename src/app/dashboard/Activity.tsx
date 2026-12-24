import Link from "next/link";
import { Chip } from "@/components/kit";
import { AlertIcon, ArrowDownLeftIcon, CATEGORY_META, CheckIcon, ClockIcon, WalletIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { formatRupees } from "@/lib/money/split";
import { paymentMethodLabel } from "@/lib/upi";
import { Steady } from "@/components/Steady";

export interface ActivityRow {
  kind: "due" | "in_review" | "paid" | "not_received" | "paid_back" | "to_approve" | "waived" | "reduced";
  at: string;
  team_id: string;
  team_name: string;
  match_id: string | null;
  title: string | null;
  amount_paise: number;
  method: string | null;
  pay_app: string | null;
  who: string | null;
  /** Waived/reduced fees: the reason. */
  note?: string | null;
}

const BallIcon = CATEGORY_META.balls.icon;
const tz = "Asia/Kolkata";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));

function dayLabel(key: string, today: string, yesterday: string) {
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" })
    .format(new Date(key + "T00:00:00Z"));
}

/** One money event: icon, what happened, team and how, amount, status. */
function Row({ r }: { r: ActivityRow }) {
  const how = r.method ? paymentMethodLabel({ method: r.method, pay_app: r.pay_app }) : "";
  const v = {
    due: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: r.team_name, chip: null, amt: "text-owe",
      href: r.match_id ? `/matches/${r.match_id}` : `/teams/${r.team_id}` },
    in_review: { icon: <ClockIcon size={20} />, title: "You paid", sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="gold">In Review</Chip>, amt: "", href: `/teams/${r.team_id}/pay` },
    paid: { icon: <CheckIcon size={20} />, title: "Payment approved", sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="green">Paid</Chip>, amt: "text-pitch", href: `/teams/${r.team_id}/pay` },
    not_received: { icon: <AlertIcon size={20} />, title: "Marked not received", sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="red">Not received</Chip>, amt: "", href: `/teams/${r.team_id}/pay` },
    paid_back: { icon: <ArrowDownLeftIcon size={20} />, title: "Paid back to you", sub: r.team_name,
      chip: <Chip tone="green">Received</Chip>, amt: "text-pitch", href: `/teams/${r.team_id}/pay` },
    to_approve: { icon: <WalletIcon size={20} />, title: `${r.who ?? "A player"} paid`, sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="gold">To approve</Chip>, amt: "", href: `/teams/${r.team_id}/payments` },
    waived: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: `${r.team_name} · fee waived${r.note ? `: ${r.note}` : ""}`,
      chip: <Chip tone="gold">Waived</Chip>, amt: "text-muted", href: r.match_id ? `/matches/${r.match_id}` : `/teams/${r.team_id}` },
    reduced: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: `${r.team_name} · fee reduced${r.note ? `: ${r.note}` : ""}`,
      chip: <Chip tone="gold">Reduced</Chip>, amt: "text-muted", href: r.match_id ? `/matches/${r.match_id}` : `/teams/${r.team_id}` },
  }[r.kind];
  return (
    <li>
      <Link href={v.href} className="flex min-h-16 items-center gap-3 py-3 transition active:opacity-70">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-wash text-ink">{v.icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{v.title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-muted">{v.sub}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {(r.kind !== "waived" && r.kind !== "reduced") || r.amount_paise > 0 ? (
            <span className={`numerals private text-[16px] font-semibold ${v.amt}`}>
              {r.kind === "due" ? "Your share: " : r.kind === "reduced" ? "−" : ""}{formatRupees(r.amount_paise)}
            </span>
          ) : null}
          {v.chip}
        </span>
      </Link>
    </li>
  );
}

/** Money events grouped by day (Indian time): Home's latest few, and the Activity page's full history. */
export function ActivityList({ rows }: { rows: ActivityRow[] }) {
  const now = Date.now();
  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86400000).toISOString());
  const groups: { key: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const key = dayKey(r.at);
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.rows.push(r);
    else groups.push({ key, rows: [r] });
  }
  return (
    <div className={`${ui.card} px-4`}><Steady>
      {groups.map((g, i) => (
        <div key={g.key} className={i ? "border-t border-line" : ""}>
          <p className="pb-1 pt-3.5 text-sm font-semibold text-muted">{dayLabel(g.key, today, yesterday)}</p>
          <ul className="divide-y divide-line"><Steady>
            {g.rows.map((r, j) => <Row key={`${r.kind}-${r.at}-${j}`} r={r} />)}
          </Steady></ul>
        </div>
      ))}
    </Steady></div>
  );
}

/** Home's Activity: your latest money events; "See all" opens the Activity page. */
export function Activity({ rows }: { rows: ActivityRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="activity-title"><Steady>
      <div className="mb-[0.6875rem] mt-[1.625rem] flex items-baseline justify-between gap-3">
        <h2 id="activity-title" className="font-display text-xl font-[550] tracking-[-0.02em]">Activity</h2>
        <Link href="/activity" className="text-[15px] font-[550] text-muted">See All</Link>
      </div>
      <ActivityList rows={rows} />
    </Steady></section>
  );
}
