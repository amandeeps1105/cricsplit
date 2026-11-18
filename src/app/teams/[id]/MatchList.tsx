import Link from "next/link";
import { ChevronIcon } from "@/components/icons";
import { isArchived, type Match, type MatchProgress } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { matchTitle, shortDate } from "@/lib/format";

type Stage = "draft" | "collecting" | "review" | "settled";

interface Row {
  m: Match;
  stage: Stage;
  total: number;
  p: MatchProgress | undefined;
  share: number | undefined;
}

const SHOW_SETTLED = 3;

/**
 * Matches in three stages, so open ones can't be mistaken for finished ones:
 * Draft (costs still going in), Collecting (someone still owes) and Settled
 * (shown as Archived once it's locked for good).
 * Captains see the team's progress; players see their own share.
 */
export function MatchList({ matches, manager, totals, progress, mine }: {
  matches: Match[];
  manager: boolean;
  totals: Map<string, number>;
  progress: Map<string, MatchProgress>;
  mine: Map<string, number>;
}) {
  const rows: Row[] = matches.map((m) => {
    const p = progress.get(m.id);
    let stage: Stage;
    if (m.status === "draft") stage = "draft";
    else if (manager) stage = p && p.paid_paise < p.due_paise ? "collecting" : "settled";
    else if (p?.my_left_paise && p.my_left_paise > 0) stage = p.my_in_review ? "review" : "collecting";
    else stage = "settled";
    return { m, stage, total: totals.get(m.id) ?? 0, p, share: mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  const done = rows.filter((r) => r.stage === "settled");

  return (
    <div className="space-y-2.5">
      {open.length > 0 && (
        <ul className="space-y-2.5" aria-label={manager ? "Open matches" : "Matches to pay for"}>
          {open.map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <p className={`flex items-center gap-2 px-1 text-sm font-semibold capitalize text-muted ${open.length ? "pt-2" : ""}`}>
            {manager ? "Settled" : "Paid & done"}
            <span className="h-px flex-1 bg-line" aria-hidden />
          </p>
          <ul className="space-y-2" aria-label={manager ? "Settled matches" : "Paid matches"}>
            {done.slice(0, SHOW_SETTLED).map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
          </ul>
          {done.length > SHOW_SETTLED && (
            <details className="group">
              <summary className="cursor-pointer list-none rounded-2xl px-1 py-2 text-sm font-semibold text-ink underline decoration-ink/25 underline-offset-4 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show {done.length - SHOW_SETTLED} more {manager ? "settled" : "paid"} match{done.length - SHOW_SETTLED === 1 ? "" : "es"}</span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <ul className="space-y-2">
                {done.slice(SHOW_SETTLED).map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function MatchRow({ r, manager }: { r: Row; manager: boolean }) {
  const { m, stage, total, p, share } = r;
  const [day, mon] = shortDate(m.match_date).split(" ");
  const card = {
    draft: "border-[1.5px] border-dashed border-line bg-card/60",
    collecting: "border border-line bg-card shadow-[0_12px_26px_-20px_rgb(16_24_40/0.5)]",
    review: "border border-gold-line bg-card shadow-[0_12px_26px_-20px_rgb(16_24_40/0.5)]",
    settled: "border border-line/70 bg-card/70",
  }[stage];
  const dateBlock = {
    draft: "bg-wash text-muted",
    collecting: "bg-cta text-cta-ink",
    review: "bg-gold-soft text-gold-ink",
    settled: "bg-turf text-pitch",
  }[stage];
  const tag = {
    draft: <Tag tone="muted">Draft</Tag>,
    collecting: <Tag tone="gold">{manager ? "Collecting" : "To pay"}</Tag>,
    review: <Tag tone="gold">In Review</Tag>,
    settled: share === undefined && !manager ? <Tag tone="muted">Didn&apos;t play</Tag>
      : isArchived(m) ? <Tag tone="muted">Archived</Tag>
      : <Tag tone="green">{manager ? "Settled" : "Paid"}</Tag>,
  }[stage];

  const left = p ? p.due_paise - p.paid_paise : 0;
  const myLeft = p?.my_left_paise ?? 0;
  const myShare = p?.my_share_paise ?? share ?? 0;

  return (
    <li>
      <Link href={`/matches/${m.id}`} data-stage={stage}
        className={`flex items-center gap-3.5 rounded-3xl px-3.5 py-3.5 transition active:scale-[0.99] ${card}`}>
        <span className={`relative grid w-[3.25rem] shrink-0 place-items-center rounded-2xl py-2 ${dateBlock}`}>
          <span className="numerals text-[1.4rem] font-normal leading-none">{day}</span>
          <span className="label-mono mt-0.5 text-[10px] opacity-80">{mon}</span>
          {stage === "settled" && (
            <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-pitch text-card ring-2 ring-card" aria-hidden>
              <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className={`block truncate font-semibold ${stage === "settled" ? "text-ink/80" : ""}`}>{matchTitle(m)}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
            {tag}
            {m.venue && <span className="truncate">{m.venue}</span>}
          </span>
          {manager && stage === "collecting" && p && p.players_due > 0 && (
            <span className="mt-2 block">
              <span className="block h-1.5 overflow-hidden rounded-full bg-wash" aria-hidden>
                <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.round((p.paid_paise / Math.max(1, p.due_paise)) * 100)}%` }} />
              </span>
              <span className="numerals mt-1 block text-xs font-semibold text-muted">{p.players_paid} of {p.players_due} paid, {formatRupees(total)} total</span>
            </span>
          )}
        </span>

        <span className="shrink-0 text-right">
          {manager ? (
            stage === "collecting" ? (
              <>
                <span className="numerals block text-[17px] font-semibold text-owe">{formatRupees(left)}</span>
                <span className="block text-xs text-muted">to collect</span>
              </>
            ) : (
              stage === "draft" && total === 0 ? (
                <span className="block text-xs text-muted">No costs yet</span>
              ) : (
                <>
                  <span className={`numerals block text-[17px] font-semibold ${stage === "settled" ? "text-ink/70" : ""}`}>{formatRupees(total)}</span>
                  {stage === "draft" && <span className="block text-xs text-muted">so far</span>}
                </>
              )
            )
          ) : stage === "collecting" || stage === "review" ? (
            <>
              <span className={`numerals block text-[17px] font-semibold ${stage === "review" ? "text-gold-ink" : "text-owe"}`}>{formatRupees(myLeft)}</span>
              <span className="block text-xs text-muted">
                {myLeft < myShare ? `${formatRupees(myShare - myLeft)} of ${formatRupees(myShare)} paid` : stage === "review" ? "In Review" : "You owe"}
              </span>
            </>
          ) : share !== undefined ? (
            <span className={`numerals block text-[17px] font-semibold ${stage === "settled" ? "text-ink/70" : ""}`}>{formatRupees(share)}</span>
          ) : null}
        </span>
        <ChevronIcon size={18} className="text-muted" />
      </Link>
    </li>
  );
}

function Tag({ tone, children }: { tone: "muted" | "gold" | "green"; children: React.ReactNode }) {
  const tones = { muted: "bg-wash text-muted", gold: "bg-gold-soft text-gold-ink", green: "bg-turf text-pitch" };
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-bold capitalize ${tones[tone]}`}>{children}</span>;
}
