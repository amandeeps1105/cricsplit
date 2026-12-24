import Link from "next/link";
import { dateParts, Ticket, TicketStub } from "@/components/Ticket";
import { type Match, type MatchProgress } from "@/lib/data";
import { lockLabel } from "@shared/matches";
import { formatRupees } from "@/lib/money/split";
import { matchTitle } from "@/lib/format";
import { matchStage, type Stage } from "@shared/matches";
import { Steady } from "@/components/Steady";
import { Tip } from "@/components/Tip";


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
 * (shown as Archived once it's locked and everyone has paid).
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
    const stage = matchStage(m, manager, p);
    return { m, stage, total: totals.get(m.id) ?? 0, p, share: mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  const done = rows.filter((r) => r.stage === "settled");

  return (
    <div className="space-y-3">
      {open.length > 0 && <StageHeading help>Open</StageHeading>}
      {open.length > 0 && (
        <ul className="space-y-3" aria-label={manager ? "Open matches" : "Matches to pay for"}><Steady>
          {open.map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
        </Steady></ul>
      )}
      {done.length > 0 && (
        <>
          <StageHeading help={open.length === 0} className={open.length ? "pt-2" : ""}>{manager ? "Settled" : "Paid & done"}</StageHeading>
          <ul className="space-y-3" aria-label={manager ? "Settled matches" : "Paid matches"}><Steady>
            {done.slice(0, SHOW_SETTLED).map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
          </Steady></ul>
          {done.length > SHOW_SETTLED && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-2xl px-1 text-[15px] font-semibold text-ink underline decoration-ink/25 underline-offset-4 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show {done.length - SHOW_SETTLED} more {manager ? "settled" : "paid"} match{done.length - SHOW_SETTLED === 1 ? "" : "es"}</span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <ul className="space-y-3"><Steady>
                {done.slice(SHOW_SETTLED).map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
              </Steady></ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

/** A group's name and a thin line. The first one also explains the stages (owner, 24 Dec 2026: it was under the list, too far down). */
function StageHeading({ help, className = "", children }: { help: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={`flex min-h-6 items-center gap-2 px-1 text-sm text-muted ${className}`}>
      <p className="font-semibold capitalize">{children}</p>
      <span className="h-px flex-1 bg-line" aria-hidden />
      {help && <p className="flex items-center text-[13px] font-medium" data-testid="stage-help">What each stage means<Tip id="stages" label="Draft, Collecting, Settled and Archived" /></p>}
    </div>
  );
}

function MatchRow({ r, manager }: { r: Row; manager: boolean }) {
  const { m, stage, total, p, share } = r;
  const date = dateParts(m.match_date);
  const status = {
    draft: "Draft",
    collecting: manager ? "Collecting" : "To pay",
    review: "In Review",
    settled: share === undefined && !manager ? "Didn't play"
      : share === 0 && !manager && total > 0 ? "Waived"
      : lockLabel(m, p) === "archived" ? "Archived"
      : manager ? "Settled" : "Paid",
  }[stage];

  const left = p ? p.due_paise - p.paid_paise : 0;
  const myLeft = p?.my_left_paise ?? 0;
  const myShare = p?.my_share_paise ?? share ?? 0;
  const asks = stage === "collecting" || stage === "review";
  // The line under the ground: what stage it's at, and the amount that goes with it.
  const amount = manager
    ? stage === "draft" ? (total === 0 ? "no costs yet" : `${formatRupees(total)} so far`) : `${formatRupees(total)}${stage === "collecting" ? " total" : ""}`
    : asks ? (myLeft < myShare ? `${formatRupees(myShare - myLeft)} of ${formatRupees(myShare)} paid` : null)
    : share !== undefined && status !== "Waived" ? formatRupees(share) : null;

  return (
    <li>
      <Link href={`/matches/${m.id}`} data-stage={stage} className="block transition active:scale-[0.99]">
        <Ticket title={matchTitle(m)}
          stub={asks
            ? <TicketStub amount top={manager ? "To collect" : stage === "review" ? "In Review" : "You owe"} main={formatRupees(manager ? left : myLeft)}
                bottom={`${date.main} ${date.bottom}`} />
            : <TicketStub {...date} />}>
          {m.venue && <span className="block break-words">{m.venue}</span>}
          <span className="block"><span className="font-semibold text-ink">{status}</span>{amount && <span className="numerals">, {amount}</span>}</span>
          {manager && stage === "collecting" && p && p.players_due > 0 && (
            <>
              <span aria-hidden className="mt-3 block h-[5px] overflow-hidden rounded-full bg-stub">
                <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.round((p.paid_paise / Math.max(1, p.due_paise)) * 100)}%` }} />
              </span>
              <span className="numerals mt-[7px] block">{p.players_paid} of {p.players_due} paid</span>
            </>
          )}
        </Ticket>
      </Link>
    </li>
  );
}
