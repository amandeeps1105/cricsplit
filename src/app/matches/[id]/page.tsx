import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Avatar, BoardFigure, BottomAction, Chip, EmptyState, Scoreboard, SectionTitle, TopBar } from "@/components/kit";
import { CATEGORY_META, ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getMatch, getMatchDetail, getMe, getRoster, getTeam } from "@/lib/data";
import { deleteMatch, finalizeMatch } from "@/lib/actions/matches";
import { formatRupees } from "@/lib/money/split";
import { longDate, matchTitle } from "@/lib/format";
import { matchShareText, waLink } from "@/lib/share";
import { WaiverControl } from "./WaiverControl";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Match" };

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ finalized?: string }>;
}) {
  const { id } = await params;
  const { finalized: justFinalized } = await searchParams;
  const supabase = await createClient();
  const [match, me, { participants, expenses, shares }] = await Promise.all([
    getMatch(supabase, id),
    getMe(supabase),
    getMatchDetail(supabase, id),
  ]);
  if (!match) notFound();
  const [team, roster] = await Promise.all([getTeam(supabase, match.team_id), getRoster(supabase, match.team_id)]);
  if (!team) notFound();

  const manager = canManage(team, me);
  const draft = match.status === "draft";
  const names = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const name = (pid: string) => names.get(pid) ?? "Former player";
  const total = expenses.reduce((s, e) => s + e.amount_paise, 0);

  const perPlayer = new Map<string, number>();
  for (const s of shares) perPlayer.set(s.player_id, (perPlayer.get(s.player_id) ?? 0) + s.amount_paise);
  const reduced = new Set(shares.filter((s) => s.adjustment === "fixed").map((s) => s.player_id));
  const myShare = me ? perPlayer.get(me) : undefined;
  const sharersOf = (eid: string) => shares.filter((s) => s.expense_id === eid);
  const paying = participants.filter((p) => !p.waived).length;

  const treasurer = roster.find((r) => r.player_id === (team.treasurer_id ?? team.captain_id));
  const shareText = matchShareText({
    teamName: team.name,
    match,
    totalPaise: total,
    lines: participants.map((p) => ({
      name: name(p.player_id),
      amountPaise: perPlayer.get(p.player_id) ?? 0,
      note: p.waived
        ? p.waive_reason ? `waived, ${p.waive_reason}` : "waived"
        : (perPlayer.get(p.player_id) ?? 0) === 0 ? "waived" : reduced.has(p.player_id) ? "reduced" : undefined,
    })),
    treasurerName: treasurer?.full_name,
    treasurerUpi: treasurer?.upi_id,
  });

  function splitLabel(e: (typeof expenses)[number]) {
    const ss = sharersOf(e.id);
    if (e.split_type === "single") return `${ss[0] ? name(ss[0].player_id) : "One player"} only`;
    if (!manager) return e.split_type === "all" ? "Split among everyone" : "Split among some players";
    const payingCount = ss.filter((s) => s.amount_paise > 0).length;
    return e.split_type === "all" ? `Split among ${payingCount}` : `${payingCount} of ${participants.length} players`;
  }

  return (
    <>
      <TopBar
        back={`/teams/${team.id}`}
        title={matchTitle(match)}
        action={manager && (
          <Link href={`/matches/${id}/edit`} className={ui.buttonSmall}>Edit</Link>
        )}
      />
      <main className={ui.page}>
        {justFinalized && (
          <p className={`${ui.success} mb-4`} role="status">
            Match finalized. Dues are live; share them with the team below.
          </p>
        )}

        <Scoreboard className="animate-rise">
          <p className="text-sm text-board-text">
            {team.name} {matchTitle(match)}
          </p>
          <p className="mb-4 font-display text-lg font-semibold text-white/90">
            {longDate(match.match_date)}
            {match.venue ? `, ${match.venue}` : ""}
          </p>
          <div className="flex items-end justify-between gap-4">
            {manager || myShare === undefined ? (
              <BoardFigure label="Match cost" value={formatRupees(total)} />
            ) : (
              <BoardFigure label="Your share" value={formatRupees(myShare)} tone={myShare === 0 ? "bail" : "white"} />
            )}
            <div className="text-right">
              <p className="text-[13px] text-board-text">Played</p>
              <p className="numerals text-[1.85rem] font-extrabold leading-[0.95]">{participants.length}</p>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-board-line pt-3 text-sm">
            <span className="text-board-text">
              {paying < participants.length ? `${participants.length - paying} waived` : "Nobody waived"}
            </span>
            {draft ? <span className="font-semibold text-bail">Draft, not shared yet</span> : <span className="font-semibold text-white">Finalized</span>}
          </div>
        </Scoreboard>

        {draft && manager && (
          <p className="mt-4 rounded-xl border border-[#efd98f] bg-[#fdf6e0] px-4 py-3 text-sm text-[#5c3f0a]">
            Players don't owe anything until you finalize. Add every cost first, then finalize to share the dues.
          </p>
        )}

        <SectionTitle
          action={manager && (
            <Link href={`/matches/${id}/expenses/new`} className={ui.buttonSmall}>
              <PlusIcon size={16} /> Add cost
            </Link>
          )}
        >
          Costs
        </SectionTitle>
        {expenses.length === 0 ? (
          <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
            {expenses.map((e) => {
              const meta = CATEGORY_META[e.category];
              const Icon = meta.icon;
              const row = (
                <>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-turf text-outfield">
                    <Icon size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.description || meta.label}</span>
                    <span className="block truncate text-sm text-muted">
                      {splitLabel(e)}. Paid by {name(e.paid_by)}
                    </span>
                  </span>
                  <span className="numerals text-lg font-bold">{formatRupees(e.amount_paise)}</span>
                </>
              );
              return (
                <li key={e.id}>
                  {manager ? (
                    <Link href={`/matches/${id}/expenses/${e.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-turf/50 active:bg-turf">
                      {row}
                      <ChevronIcon size={18} className="text-muted" />
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3.5">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <SectionTitle>{manager ? "Who owes what" : "Who played"}</SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`}>
          {participants
            .slice()
            .sort((a, b) => name(a.player_id).localeCompare(name(b.player_id)))
            .map((p) => {
              const amount = perPlayer.get(p.player_id);
              return (
                <li key={p.player_id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={name(p.player_id)} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {name(p.player_id)}
                        {p.player_id === me && <span className="text-muted"> (you)</span>}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {p.waived && <Chip tone="gold">Waived{p.waive_reason ? `: ${p.waive_reason}` : ""}</Chip>}
                        {reduced.has(p.player_id) && <Chip>Reduced fee</Chip>}
                        {manager && (draft || p.waived) && <WaiverControl matchId={id} playerId={p.player_id} waived={p.waived} />}
                      </div>
                    </div>
                    {amount !== undefined && <span className="numerals text-lg font-bold">{formatRupees(amount)}</span>}
                  </div>
                </li>
              );
            })}
        </ul>

        {manager && draft && (
          <ActionForm action={deleteMatch} className="mt-8 flex justify-center">
            <input type="hidden" name="match" value={id} />
            <input type="hidden" name="team" value={team.id} />
            <ConfirmSubmit label="Delete this draft match" confirmLabel="Delete" question="This can't be undone."
              className="text-sm font-semibold text-ball underline-offset-2 hover:underline" />
          </ActionForm>
        )}
      </main>

      {manager && (
        <BottomAction>
          {draft ? (
            <ActionForm action={finalizeMatch} className="space-y-2">
              <input type="hidden" name="match" value={id} />
              <input type="hidden" name="team" value={team.id} />
              <ConfirmSubmit
                label={expenses.length === 0 ? "Add costs to finalize" : `Finalize and share dues`}
                confirmLabel="Finalize"
                question="Dues go live for everyone."
                className={ui.button}
                confirmClassName={`${ui.button} w-auto px-6`}
              />
            </ActionForm>
          ) : (
            <a href={waLink(shareText)} target="_blank" rel="noopener noreferrer" className={`${ui.button} bg-[#1f8f4e] hover:bg-[#187a42]`}>
              <WhatsAppIcon size={20} /> Share dues on WhatsApp
            </a>
          )}
        </BottomAction>
      )}
    </>
  );
}
