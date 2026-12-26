import Link from "next/link";
import { dateParts, Ticket, TicketStub } from "@/components/Ticket";
import { type Match, type MatchProgress } from "@/lib/data";
import { lockLabel } from "@shared/matches";
import { formatRupees } from "@/lib/money/split";
import { matchTitle } from "@/lib/format";
import { matchStage, type Stage } from "@shared/matches";
import { Steady } from "@/components/Steady";
import { Tip } from "@/components/Tip";
import { ListHeading } from "@/components/kit";
import { ticketShare, type MyPart } from "@shared/ticket-share";
import { MatchStack } from "./MatchStack";

interface Row {
  m: Match;
  stage: Stage;
  total: number;
  p: MatchProgress | undefined;
  share: number | undefined;
  my: MyPart | undefined;
}

/**
 * Matches in three stages, so open ones can't be mistaken for finished ones:
 * Draft (costs still going in), Collecting (someone still owes) and Settled,
 * then Archived (locked, and everyone has paid) in a section of its own.
 * Captains see the team's progress; players see their own share.
 */
export function MatchList({ matches, manager, totals, progress, mine, collects, player }: {
  matches: Match[];
  manager: boolean;
  totals: Map<string, number>;
  progress: Map<string, MatchProgress>;
  mine: Map<string, MyPart>;
  /** I hold the team's money. */
  collects: boolean;
  /** I'm in this team (the admin may only be looking). */
  player: boolean;
}) {
  const rows: Row[] = matches.map((m) => {
    const p = progress.get(m.id);
    const stage = matchStage(m, manager, p);
    return { m, stage, total: totals.get(m.id) ?? 0, p, share: mine.get(m.id)?.paise, my: mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  // Archived matches have their own section (owner, 25 Dec 2026): locked, and everyone has paid.
  const isOld = (r: Row) => lockLabel(r.m, r.p) === "archived";
  const done = rows.filter((r) => r.stage === "settled" && !isOld(r));
  const archived = rows.filter((r) => r.stage === "settled" && isOld(r));

  return (
    <div className="space-y-3">
      {open.length > 0 && <StageHeading help>Open</StageHeading>}
      {open.length > 0 && (
        <ul className="space-y-3" aria-label={manager ? "Open matches" : "Matches to pay for"}><Steady>
          {open.map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
        </Steady></ul>
      )}
      {done.length > 0 && (
        <DoneMatches rows={done} collects={collects} player={player} heading={manager ? "Settled" : "Paid & done"} kind={manager ? "Settled" : "Paid"}
          help={open.length === 0} first={open.length === 0} />
      )}
      {archived.length > 0 && (
        <DoneMatches rows={archived} collects={collects} player={player} heading="Archived" kind="Archived"
          help={open.length + done.length === 0} first={open.length + done.length === 0} />
      )}
    </div>
  );
}

/** Finished matches under their heading, as a pile to swipe through (owner, 26 Dec 2026). */
function DoneMatches({ rows, collects, player, heading, kind, help, first }: {
  rows: Row[]; collects: boolean; player: boolean; heading: string; kind: "Settled" | "Paid" | "Archived"; help: boolean; first: boolean;
}) {
  return (
    <>
      <StageHeading help={help} className={first ? "" : "pt-2"}>{heading}</StageHeading>
      <MatchStack label={`${kind} matches`} tickets={rows.map((r) => <DoneTicket key={r.m.id} r={r} collects={collects} player={player} />)} />
    </>
  );
}

/** A finished match: what it cost and my share. The link lies under the words, so the tick can be tapped on its own. */
function DoneTicket({ r: { m, total, my }, collects, player }: { r: Row; collects: boolean; player: boolean }) {
  const date = dateParts(m.match_date);
  const share = ticketShare(my, collects);
  return (
    <div className="relative h-full">
      <Link href={`/matches/${m.id}`} data-stage="settled" draggable={false} aria-label={`${matchTitle(m)}, ${date.main} ${date.bottom}`}
        className="absolute inset-0 rounded-3xl" />
      <div className="pointer-events-none relative h-full">
        <Ticket className="ticket-lines h-full" title={matchTitle(m)} stub={<TicketStub {...date} />}>
          {m.venue && <span className="block break-words">{m.venue}</span>}
          <span className="mt-0.5 block">Total Match Cost : <b className="numerals font-[650] text-ink">{formatRupees(total)}</b></span>
          {player && (
            <span className="mt-0.5 flex flex-wrap items-center" data-testid="your-share">
              Your Share :&nbsp;
              <span className="inline-flex items-center">
                <b className="numerals font-[650] text-ink">{share.text}</b>
                {share.label && <span className="pointer-events-auto inline-flex"><Tip sign label={share.label} /></span>}
              </span>
            </span>
          )}
        </Ticket>
      </div>
    </div>
  );
}

/** The first group also explains the stages (owner, 24 Dec 2026: it was under the list, too far down). */
function StageHeading({ help, className = "", children }: { help: boolean; className?: string; children: React.ReactNode }) {
  return (
    <ListHeading className={className} testId="stage-help"
      side={help && <>What each stage means<Tip id="stages" label="Draft, Collecting, Settled and Archived" /></>}>{children}</ListHeading>
  );
}

function MatchRow({ r, manager }: { r: Row; manager: boolean }) {
  const { m, stage, total, p, share } = r;
  const date = dateParts(m.match_date);
  const status = {
    draft: "Draft",
    collecting: manager ? "Collecting" : "To pay",
    review: "In Review",
    settled: "", // DoneTicket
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
