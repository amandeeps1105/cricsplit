import { RopePage } from "@/components/Ground";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE } from "@/components/GroundHead";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMatch, getMatchDetail, getMe, getRoster, getTeam } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { matchTitle } from "@/lib/format";
import { splitTable } from "@shared/split-explain";
import { toPayBacks } from "@shared/pay-back";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Every player's split" };

/**
 * The whole match as a table (owner, 11 Dec 2026; its own page since 23 Dec 2026): players down the side, this match's
 * costs across the top, then each one's share, what he paid upfront and what he owes or is owed. Finalized matches only.
 */
export default async function SplitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [match, me, { participants, expenses, shares }] = await Promise.all([getMatch(supabase, id), getMe(supabase), getMatchDetail(supabase, id)]);
  if (!match) notFound();
  if (match.status === "draft") redirect(`/matches/${id}`);
  const [team, roster, payBacks] = await Promise.all([getTeam(supabase, match.team_id), getRoster(supabase, match.team_id),
    supabase.rpc("match_paybacks", { p_match: id }).then(({ data }) => toPayBacks(data))]);
  if (!team) notFound();
  const names = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const table = splitTable({ costs: expenses, shares, participants, name: (pid) => names.get(pid) ?? "Former player", me });
  if (table.columns.length === 0) redirect(`/matches/${id}`);
  const treasurer = roster.find((r) => r.player_id === (team.treasurer_id ?? team.captain_id));
  const mine = table.rows.find((r) => r.you);
  // What the team still owes the reader for this match: gone once he's been paid back (owner, 29 Dec 2026).
  const stillOwed = me && payBacks.has(me) ? payBacks.get(me)!.left_paise : Math.max(0, -(mine?.net ?? 0));
  const cell = "numerals whitespace-nowrap px-2 py-2.5 text-right";
  // The names stay in place while the table is swiped sideways; the card's own colour is behind them.
  const side = "sticky left-0 z-10 max-w-[9.5rem] break-words bg-card-1 py-2.5 pl-[1.125rem] pr-2 text-left font-semibold";

  mustAnswer();
  return (
    <RopePage className="split-page">
      <GroundHead back={`/matches/${id}`} space={[0, 0]}>
        <p className={`${PHOTO_LINE} pt-3.5`}>{matchTitle(match)}</p>
        <h1 className={PHOTO_TITLE}>Every Player&apos;s Split</h1>
      </GroundHead>
      <PageMain className={`${COLUMN} pt-6`}>
        <div className={`${ui.card} overflow-hidden`} data-testid="split-table">
          <div className="overflow-x-auto overscroll-x-contain py-1" tabIndex={0} role="region" aria-label="Every player's split, swipe sideways">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr className="text-muted"><Steady>
                  <th scope="col" className={`${side} !font-[550]`}>Player</th>
                  {table.columns.map((c) => <th key={c.id} scope="col" className={`${cell} font-[550]`}>{c.label}</th>)}
                  <th scope="col" className={`${cell} font-[550]`}>Share</th>
                  <th scope="col" className={`${cell} font-[550]`}>Paid upfront</th>
                  <th scope="col" className={`${cell} pr-[1.125rem] font-[550]`}>Owes / owed</th>
                </Steady></tr>
              </thead>
              <tbody><Steady>
                {table.rows.map((r) => (
                  <tr key={r.player_id} className="border-t border-line"><Steady>
                    <th scope="row" className={side}>{r.name}{r.you && <span className="font-normal text-muted"> (You)</span>}</th>
                    {r.cells.map((c, i) => (
                      <td key={table.columns[i].id} className={cell}>
                        {c.amount === null ? <span className="text-muted">–</span> : formatRupees(c.amount)}
                        {c.mark && <span className="block text-[13px] text-gold-ink">{c.mark}</span>}
                      </td>
                    ))}
                    <td className={`${cell} font-[650]`}>{formatRupees(r.share)}</td>
                    <td className={cell}>{r.upfront ? formatRupees(r.upfront) : <span className="text-muted">–</span>}</td>
                    <td className={`${cell} pr-[1.125rem] ${r.net < 0 ? "text-pitch" : ""}`}>
                      {r.net > 0 ? `owes ${formatRupees(r.net)}` : r.net < 0 ? `owed ${formatRupees(-r.net)}` : <span className="text-muted">–</span>}
                    </td>
                  </Steady></tr>
                ))}
                <tr className="border-t-2 border-line font-[650]"><Steady>
                  <th scope="row" className={side}>Total</th>
                  {table.totals.cells.map((t, i) => <td key={table.columns[i].id} className={cell}>{formatRupees(t)}</td>)}
                  <td className={cell}>{formatRupees(table.totals.share)}</td>
                  <td className={cell}>{formatRupees(table.totals.upfront)}</td>
                  <td />
                </Steady></tr>
              </Steady></tbody>
            </table>
          </div>
        </div>
        {/* Only for the reader when the team owes him and he isn't the one collecting (owner, 11 Dec 2026). */}
        {stillOwed > 0 && treasurer && treasurer.player_id !== me && (
          <p className={`${ui.card} mt-3 px-[1.125rem] py-3.5 text-[15px] font-semibold text-pitch`} data-testid="split-table-payback">
            {treasurer.full_name.split(" ")[0]} will collect what you&apos;re owed ({formatRupees(stillOwed)}) from the others, then pay you by UPI or cash.
          </p>
        )}
        <p className="mx-auto mt-3 max-w-[22rem] text-center text-[15px] text-muted">
          Swipe the table sideways. Share minus paid upfront is what each player owes, or is owed back, for this match&apos;s
          costs only. Payments are on the Payments page.
        </p>
      </PageMain>
    </RopePage>
  );
}
