import Link from "next/link";
import { Avatar } from "@/components/kit";
import { WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { formatRupees } from "@/lib/money/split";
import { reminderText, waLink } from "@/lib/share";
import type { CollectingMatch, MatchDueRow } from "@shared/dues-by-match";
import { owesLine } from "@shared/dues-by-match";
import { payBackReady } from "@shared/payback";
import type { MatchProgress } from "@shared/matches";
import { Steady } from "@/components/Steady";

/**
 * Dues by match (owner, 11 Dec 2026): the chips to pick a match, and that match's list. Links keep
 * the Dues tab open (#dues) and the page where it is.
 */
export function DuesMatchChips({ teamId, matches, selected }: { teamId: string; matches: CollectingMatch[]; selected: string | null }) {
  const chip = (on: boolean) =>
    `pill text-[15px] ${on ? "pill-on" : ""}`;
  return (
    <nav aria-label="Dues for which match" className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1"><Steady>
      <Link href={`/teams/${teamId}#dues`} scroll={false} replace aria-current={!selected ? "page" : undefined} className={chip(!selected)}>
        All matches
      </Link>
      {matches.map((m) => (
        <Link key={m.match_id} href={`/teams/${teamId}?dues=${m.match_id}#dues`} scroll={false} replace
          aria-current={selected === m.match_id ? "page" : undefined} className={chip(selected === m.match_id)}>
          {m.label}
        </Link>
      ))}
    </Steady></nav>
  );
}

export function MatchDuesList({ teamId, teamName, rows, people, owedTotal, collectorHolding, progress }: {
  teamId: string;
  teamName: string;
  rows: MatchDueRow[];
  people: Map<string, { full_name: string; avatar_url: string | null; phone: string | null; net_paise: number }>;
  /** What the team owes each player in all (Pay back waits until the collector holds that much). */
  owedTotal: Map<string, number>;
  collectorHolding: number;
  progress: MatchProgress | undefined;
}) {
  const still = rows.filter((r) => r.kind === "owes").length;
  return (
    <>
      {progress && progress.due_paise > 0 && (
        <p className="mb-2 text-sm text-muted" data-testid="match-dues-summary">
          <span className="numerals font-semibold text-ink">{formatRupees(progress.paid_paise)}</span> of {formatRupees(progress.due_paise)} collected
          {still > 0 ? ` · ${still} still to pay` : " · everyone has paid"}
        </p>
      )}
      {rows.length === 0 ? (
        <p className={`${ui.card} p-4 text-sm text-muted`}>Nothing left to collect or pay back for this match.</p>
      ) : (
        <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} data-testid="match-dues"><Steady>
          {rows.map((r) => {
            const p = people.get(r.player_id);
            const name = p?.full_name ?? "Former player";
            const remind = r.kind === "owes" && p?.phone && (p.net_paise ?? 0) > 0
              ? waLink(reminderText({ name, teamName, amountPaise: p.net_paise }), p.phone)
              : null;
            return (
              <li key={`${r.kind}-${r.player_id}`} className="flex min-h-[4.5rem] items-center gap-3 py-3">
                <Avatar name={name} src={p?.avatar_url} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{name}</p>
                  <p className="text-sm text-muted">{r.kind === "owes" ? owesLine(r) : "Team owes them for this match"}</p>
                </div>
                <span className={`numerals text-[19px] font-medium ${r.kind === "owes" ? "" : "text-pitch"}`}>
                  {formatRupees(r.amount_paise)}
                </span>
                {remind && (
                  <a href={remind} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${name} on WhatsApp`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-turf text-pitch transition active:scale-95">
                    <WhatsAppIcon size={18} />
                  </a>
                )}
                {r.kind === "owed" && (
                  payBackReady(collectorHolding, owedTotal.get(r.player_id) ?? r.amount_paise).ready ? (
                    <Link href={`/teams/${teamId}/payments#pay-back`} className={`${ui.buttonSmallPrimary} shrink-0`}>Pay back</Link>
                  ) : (
                    <Link href={`/teams/${teamId}/payments#pay-back`} data-testid="payback-later"
                      aria-label={`Pay back ${name} later: not enough team money in hand yet`}
                      className={`${ui.buttonSmall} shrink-0 opacity-50`}>Pay back</Link>
                  )
                )}
              </li>
            );
          })}
        </Steady></ul>
      )}
    </>
  );
}
