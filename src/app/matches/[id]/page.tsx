import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import Link from "next/link";
import { HeaderBell } from "@/components/HeaderBell";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Avatar, BottomAction, Chip, EmptyState, HeroCard, SectionTitle, TeamBadge, skyPill } from "@/components/kit";
import { CountUp } from "@/components/CountUp";
import { ArrowIcon, CATEGORY_META, ChevronIcon, ClockIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { BackLink } from "@/components/BackButton";
import { DownloadPdfButton } from "./DownloadPdfButton";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getAdjustments, getMatch, getMatchDetail, getMatchProgress, getMe, getRoster, getTeam, isArchived, roleOf } from "@/lib/data";
import { archiveMatch } from "@/lib/actions/adjustments";
import { lockLabel } from "@shared/matches";
import { AdjustmentForm } from "./AdjustmentForm";
import { AdjustmentList } from "./Adjustments";
import { deleteMatch, finalizeMatch, reopenMatch } from "@/lib/actions/matches";
import { formatRupees } from "@/lib/money/split";
import { longDate, matchTitle } from "@/lib/format";
import { matchReminderText, matchShareText, waLink } from "@/lib/share";
import { WaiverControl } from "./WaiverControl";
import { PlayerName } from "@/components/PlayerCard";
import { MatchLog, type MatchLogLine } from "./MatchLog";
import { byName, CAT_LABEL, COST_COLOURS, matchView, PAID_LOOK, whoOwes, type PaidStatus, type PayDetail } from "@shared/match-view";
import { ProofView } from "@/components/ProofView";
import { proofLinks } from "@/lib/server/payment-proof";
import { PAY_APP_LABEL } from "@shared/upi";
import { explainCosts, mySum, splitTable } from "@shared/split-explain";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Match" };

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ finalized?: string; pdf?: string }>;
}) {
  const { id } = await params;
  const { finalized: justFinalized, pdf: pdfError } = await searchParams;
  const supabase = await createClient();
  const [match, me, { participants, expenses, shares }, { data: adminAccount }, { data: adminUnlocked }] = await Promise.all([
    getMatch(supabase, id),
    getMe(supabase),
    getMatchDetail(supabase, id),
    supabase.rpc("is_admin_account"),
    supabase.rpc("is_admin"),
  ]);
  if (!match) notFound();
  const [team, roster, adjustments, progress, payDetails] = await Promise.all([
    getTeam(supabase, match.team_id), getRoster(supabase, match.team_id),
    match.status === "finalized" ? getAdjustments(supabase, id) : Promise.resolve([]),
    // What's left for me to pay on this match (for the pinned Pay button).
    match.status === "finalized" ? getMatchProgress(supabase, match.team_id) : Promise.resolve(new Map()),
    // Everyone who played sees whether, and when, each player paid his share of this match
    // (how, and In Review dates, only for the captain, treasurer and admin).
    match.status === "finalized"
      ? supabase.rpc("match_pay_details", { p_match: id }).then(({ data }) =>
          ((data ?? []) as PayDetail[]).map((d) => ({ ...d, amt: Number(d.amt), paid: Number(d.paid) })))
      : Promise.resolve([] as PayDetail[]),
  ]);
  if (!team) notFound();

  const manager = canManage(team, me);
  // Match log (owner, 9 Dec 2026): captain, treasurer and admin only; the database checks it too.
  const log = manager || adminAccount
    ? (((await supabase.rpc("match_log", { p_match: id })).data ?? []) as MatchLogLine[])
    : [];
  // Section T2: "View screenshot" on a paid line: the player his own, captain/treasurer everyone's.
  const proofRows = match.status === "finalized"
    ? (((await supabase.rpc("match_proofs", { p_match: id })).data ?? []) as { player_id: string; payment_id: string }[])
    : [];
  const proofUrls = await proofLinks(supabase, proofRows.map((r) => r.payment_id));
  const proofsBy = new Map<string, string[]>();
  for (const r of proofRows) {
    const url = proofUrls.get(r.payment_id);
    if (url) proofsBy.set(r.player_id, [...(proofsBy.get(r.player_id) ?? []), url]);
  }
  const captain = roleOf(team, me) === "captain";
  const draft = match.status === "draft";
  // Archived: locked for good; fixes are added as adjustments.
  const archived = isArchived(match);
  // The label: Archived only once everyone has paid; locked but collecting says so.
  const lock = lockLabel(match, progress.get(id));
  // Finalized matches are locked; a manager reopens them to fix mistakes.
  const editable = manager && draft;
  const names = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const name = (pid: string) => names.get(pid) ?? "Former player";
  const photos = new Map(roster.map((r) => [r.player_id, r.avatar_url]));
  // Totals, each player's share and "how we got your share" (shared with the app).
  const { costs, total, perPlayer, reduced, myShare, splitLabel: split, byCategory, myLines: lines, waiverSummary } = matchView({ expenses, shares, participants, me });
  const myLines = lines.map((l) => ({ ...l, label: l.description || CATEGORY_META[l.category].label }));
  const myLeft = progress.get(id)?.my_left_paise ?? null;

  const treasurer = roster.find((r) => r.player_id === (team.treasurer_id ?? team.captain_id));
  // Players waived on a cost but paying for others: say which ("Balls waived") in the WhatsApp text.
  const costWaived = new Set(shares.filter((s) => s.adjustment === "waived" && costs.some((e) => e.id === s.expense_id)).map((s) => s.player_id));
  const byCostWaived = (pid: string) => costs.filter((e) => shares.some((s) => s.expense_id === e.id && s.player_id === pid && s.adjustment === "waived"))
    .map((e) => CAT_LABEL[e.category]).join(" & ");
  const shareText = matchShareText({
    teamName: team.name,
    match,
    totalPaise: total,
    lines: participants.map((p) => ({
      name: name(p.player_id),
      amountPaise: perPlayer.get(p.player_id) ?? 0,
      note: p.waived
        ? p.waive_reason ? `waived, ${p.waive_reason}` : "waived"
        : (perPlayer.get(p.player_id) ?? 0) === 0 ? "waived"
        : [reduced.has(p.player_id) && "reduced",
           costWaived.has(p.player_id) && `${byCostWaived(p.player_id)} waived`].filter(Boolean).join(", ") || undefined,
    })),
    treasurerName: treasurer?.full_name,
    teamId: match.team_id,
  });

  // Who still owes for this match (payments clear each player's oldest match first).
  const unpaid = manager && !draft
    ? (((await supabase.rpc("match_unpaid", { p_match: id })).data ?? []) as { full_name: string; left_paise: number; in_review: boolean }[])
        .filter((u) => !u.in_review)
    : [];
  const reminderText = unpaid.length
    ? matchReminderText({ teamName: team.name, match, collectorName: treasurer?.full_name, teamId: match.team_id,
        unpaid: unpaid.map((u) => ({ name: u.full_name, leftPaise: Number(u.left_paise) })) })
    : null;

  const splitLabel = (e: (typeof expenses)[number]) => split(e, name);

  // "How the split works" for everyone who played, once the match is finalized (owner, 10 Dec 2026).
  const explained = draft ? [] : explainCosts({ costs, shares, participants, name, me });
  const mine = draft ? null : mySum({ costs, shares, me });
  const table = draft || !explained.length ? null : splitTable({ costs, shares, participants, name, me });
  const captainName = roster.find((r) => r.player_id === team.captain_id)?.full_name;

  // "Waive match fee" covers only Everyone costs: say how much, and which (owner, 10 Dec 2026).
  const everyoneCosts = costs.filter((e) => e.split_type === "all");
  const waiveEffect = (pid: string) => {
    const mine = shares.filter((s) => s.player_id === pid && s.adjustment === "none" && everyoneCosts.some((e) => e.id === s.expense_id));
    const what = [...new Set(everyoneCosts.map((e) => CAT_LABEL[e.category]))].join(", ");
    const amount = mine.reduce((t, s) => t + s.amount_paise, 0);
    const rest = costs.some((e) => e.split_type !== "all") ? " Food, drinks and one-player costs still count." : "";
    return `Waives ${formatRupees(amount)} (${what}).${rest}`;
  };

  return (
    <>
      {/* The fixture on the sky: both crests, big, with the match's state between them. */}
      <header className="sky pb-24">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex min-h-12 items-center justify-between gap-3">
            <BackLink href={`/teams/${team.id}`} className="sky-btn -ml-1" />
            <span className="flex items-center gap-2">
              <HeaderBell />
              {editable && <Link href={`/matches/${id}/edit`} className={skyPill}>Edit</Link>}
            </span>
          </div>
          <p className="label-mono mt-2 text-center text-ink/70">{longDate(match.match_date)}{match.venue ? ` · ${match.venue}` : ""}</p>
          <div className="mt-4 flex items-start justify-between gap-2">
            <span className="flex min-w-[76px] max-w-28 flex-1 basis-0 flex-col items-center gap-2 text-center text-sm font-semibold">
              <TeamBadge name={team.name} logoUrl={team.logo_url} size={64} />
              <span className="line-clamp-1 w-full break-words">{team.name}</span>
            </span>
            <span className="flex min-w-0 max-w-[50%] flex-col items-center gap-2 pt-3 text-center">
              <h1 className="font-display text-2xl font-light text-ink/80"><span className="sr-only">{matchTitle(match)}</span><span aria-hidden>vs</span></h1>
              {draft ? <span className="inline-flex items-center"><Chip tone="gold">Draft, not shared yet</Chip><Tip id="draft" label="a draft" /></span>
                : lock === "archived" ? <span className="inline-flex items-center"><Chip>Archived</Chip><Tip id="archived" label="archived" /></span>
                : lock === "locked" ? <span className="inline-flex items-center"><Chip tone="gold">Match Locked · Collecting</Chip><Tip id="locked" label="a locked match" /></span>
                : <Chip tone="green">Finalized</Chip>}
            </span>
            <span className="flex min-w-[76px] max-w-28 flex-1 basis-0 flex-col items-center gap-2 text-center text-sm font-semibold">
              <TeamBadge name={match.opponent ?? "TBD"} tone="blue" size={64} />
              <span className="line-clamp-1 w-full break-words">{match.opponent ?? "Opponent"}</span>
            </span>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg px-4 pb-24 sm:px-6">
        <HeroCard>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="label-mono text-muted">{manager || myShare === undefined ? "Match cost" : "Your share"}</p>
              <p className="mt-2 text-[2.6rem] text-ink">
                <CountUp paise={manager || myShare === undefined ? total : myShare} />
              </p>
            </div>
            <div className="pb-1 text-right">
              <p className="label-mono text-muted">Played</p>
              <p className="amount-hero mt-1.5 text-2xl">{participants.length}</p>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted">{waiverSummary}</p>

          {!manager && myLines.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <p className="label-mono text-faint">How we got {formatRupees(myShare ?? 0)}</p>
              <ul className="mt-1.5">
                {myLines.map((l, i) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="flex min-w-0 items-center gap-2.5 text-muted">
                      <i aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: COST_COLOURS[i % COST_COLOURS.length] }} />
                      <span className="truncate">{l.label}</span>
                      <span className="label-mono shrink-0 text-[10px] text-faint">{formatRupees(l.amount)} {l.how}</span>
                    </span>
                    <b className="numerals shrink-0 font-semibold text-ink">{formatRupees(l.mine)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(manager || myLines.length === 0) && total > 0 && byCategory.length > 1 && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <div className="flex h-2 gap-1" aria-hidden>
                {byCategory.map(([c, v], i) => <i key={c} className="rounded-full" style={{ flex: v, background: COST_COLOURS[i % COST_COLOURS.length] }} />)}
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {byCategory.map(([c, v], i) => (
                  <li key={c} className="flex items-center gap-1.5">
                    <i aria-hidden className="h-2 w-2 rounded-full" style={{ background: COST_COLOURS[i % COST_COLOURS.length] }} />
                    {CATEGORY_META[c as keyof typeof CATEGORY_META].label} {Math.round((100 * v) / total)}%
                  </li>
                ))}
              </ul>
            </div>
          )}
        </HeroCard>

        {justFinalized && (
          <p className={`${ui.success} mt-4`} role="status">
            Match finalized. Dues are live; share them with the team below.
          </p>
        )}

        {editable && (
          <p className="mt-4 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            Players don't owe anything until you finalize. Add every cost first, then finalize to share the dues.
          </p>
        )}

        <SectionTitle
          action={editable && (
            <Link href={`/matches/${id}/expenses/new`} className={ui.buttonSmall}>
              <PlusIcon size={16} /> Add cost
            </Link>
          )}
        >
          Match costs
        </SectionTitle>
        {explained.length > 0 && <p className={`${ui.hint} -mt-1 mb-2`}>Tap a cost to see how it was split.</p>}
        {costs.length === 0 ? (
          <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line overflow-hidden`} data-testid={explained.length ? "split-explained" : undefined}>
            {costs.map((e) => {
              const x = explained.find((c) => c.id === e.id);
              const meta = CATEGORY_META[e.category];
              const Icon = meta.icon;
              const row = (
                <>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-turf text-pitch">
                    <Icon size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.description || meta.label}</span>
                    <span className="block truncate text-sm text-muted">{splitLabel(e)}</span>
                    <span className="block truncate text-sm text-muted">Paid by <span className="font-medium text-ink">{name(e.paid_by)}</span></span>
                  </span>
                  <span className="numerals text-lg font-bold">{formatRupees(e.amount_paise)}</span>
                </>
              );
              if (x) {
                // Finalized: the cost opens to show how it was split (owner, 10 Dec 2026).
                return (
                  <li key={e.id}>
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition hover:bg-turf/50 [&::-webkit-details-marker]:hidden">
                        {row}
                        <ChevronIcon size={18} className="text-muted transition group-open:rotate-90" />
                      </summary>
                      <div className="space-y-2 px-4 pb-4 text-sm">
                        <p>{x.paidBy} paid {formatRupees(x.amount)} for it, so the team pays him back.</p>
                        {x.sentences.map((t) => <p key={t}>{t}</p>)}
                        <ul className="divide-y divide-line rounded-2xl border border-line">
                          {x.people.map((p) => (
                            <li key={p.player_id} className="flex items-start justify-between gap-3 px-3 py-2">
                              <span className="min-w-0">
                                <span className="block font-medium">{p.name}{p.you && <span className="text-muted"> (you)</span>}</span>
                                {p.note && <span className="block text-xs text-gold-ink">{p.note}</span>}
                              </span>
                              <b className="numerals shrink-0">{formatRupees(p.amount)}</b>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  </li>
                );
              }
              return (
                <li key={e.id}>
                  {editable ? (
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

        {mine && explained.length > 0 && <p className={`${ui.card} mt-3 p-4 text-sm font-semibold`} data-testid="my-sum">{mine.text}</p>}
        {table && (
          // "Understand the Split Better" (owner, 11 Dec 2026): the whole match as a table, closed until tapped.
          <details className={`${ui.card} group mt-3 overflow-hidden`} data-testid="split-table">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
              Understand the Split Better
              <ChevronIcon size={18} className="text-muted transition group-open:rotate-90" />
            </summary>
            {table.columns.length > 1 && <p data-testid="split-swipe" className="border-t border-line px-4 py-2 text-xs text-muted">Swipe sideways to see every cost and the totals →</p>}
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-max border-collapse text-sm">
                <thead>
                  <tr className="bg-turf/60 text-left text-xs font-semibold text-muted">
                    <th scope="col" className="sticky left-0 z-10 bg-[color-mix(in_srgb,var(--color-turf)_60%,var(--color-card))] px-3 py-2">Player</th>
                    {table.columns.map((c) => <th key={c.id} scope="col" className="px-3 py-2 text-right">{c.label}</th>)}
                    <th scope="col" className="px-3 py-2 text-right text-ink">Share</th>
                    <th scope="col" className="px-3 py-2 text-right">Paid upfront</th>
                    <th scope="col" className="px-3 py-2 text-right">Owes / owed</th>
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((r) => (
                    <tr key={r.player_id} className={`border-t border-line ${r.you ? "bg-turf/40" : ""}`}>
                      <th scope="row" className={`sticky left-0 z-10 px-3 py-2 text-left font-medium ${r.you ? "bg-[color-mix(in_srgb,var(--color-turf)_40%,var(--color-card))]" : "bg-card"}`}>
                        {r.name}{r.you && <span className="text-muted"> (you)</span>}
                      </th>
                      {r.cells.map((c, i) => (
                        <td key={table.columns[i].id} className="numerals px-3 py-2 text-right">
                          {c.amount === null ? <span className="text-muted">–</span> : formatRupees(c.amount)}
                          {c.mark && <span className="block text-[11px] text-gold-ink">{c.mark}</span>}
                        </td>
                      ))}
                      <td className="numerals px-3 py-2 text-right font-semibold">{formatRupees(r.share)}</td>
                      <td className="numerals px-3 py-2 text-right">{r.upfront ? formatRupees(r.upfront) : <span className="text-muted">–</span>}</td>
                      <td className={`numerals px-3 py-2 text-right ${r.net < 0 ? "text-pitch" : ""}`}>
                        {r.net > 0 ? `owes ${formatRupees(r.net)}` : r.net < 0 ? `owed ${formatRupees(-r.net)}` : <span className="text-muted">–</span>}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-line font-semibold">
                    <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left">Total</th>
                    {table.totals.cells.map((t, i) => <td key={table.columns[i].id} className="numerals px-3 py-2 text-right">{formatRupees(t)}</td>)}
                    <td className="numerals px-3 py-2 text-right">{formatRupees(table.totals.share)}</td>
                    <td className="numerals px-3 py-2 text-right">{formatRupees(table.totals.upfront)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="border-t border-line px-4 py-3 text-xs text-muted">
              Share − paid upfront = what each player owes, or is owed back. This is for this match&apos;s costs only; payments are on the Payments page.
            </p>
            {/* Only for the reader when the team owes him and he isn't the one collecting (owner, 11 Dec 2026). */}
            {(() => {
              const mineRow = table.rows.find((r) => r.you);
              if (!mineRow || mineRow.net >= 0 || !treasurer || treasurer.player_id === me) return null;
              return (
                <p className="border-t border-line px-4 py-3 text-sm font-semibold text-pitch" data-testid="split-table-payback">
                  {treasurer.full_name.split(" ")[0]} will collect what you&apos;re owed ({formatRupees(-mineRow.net)}) from the others, then pay you by UPI or cash.
                </p>
              );
            })()}
          </details>
        )}
        {explained.length > 0 && <p className="mt-3 text-center text-sm text-muted">Still looks wrong? Ask {captainName ?? "your captain"}, or report it below.</p>}

        <SectionTitle>{manager ? "Who owes what" : "Who pays what"}<Tip id="shares" label="waived, reduced and paid" /></SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`} data-testid="who-owes">
          {whoOwes({
            participants, expenses, shares, details: payDetails, name, me,
            adjustmentDates: new Map(adjustments.map((a) => [a.id, a.created_at])),
            appLabel: (app) => PAY_APP_LABEL[app],
            collector: treasurer ? { id: treasurer.player_id, name: treasurer.full_name } : null,
          }).map((r) => (
            <li key={r.player_id} className="px-4 py-3" data-testid={`owes-${r.player_id}`}>
              <div className="flex items-start gap-3">
                <Avatar name={r.name} src={photos.get(r.player_id)} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-baseline font-medium">
                    {/* Tap the name for his Profile card (owner, 7 Dec 2026). */}
                    {r.name === "Former player" ? <span className="truncate">{r.name}</span>
                      : <PlayerName teamId={match.team_id} playerId={r.player_id} name={r.name} />}
                    {r.you && <span className="shrink-0 text-muted">&nbsp;(you)</span>}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {r.notes.map((n) => <Chip key={n.text} tone={n.gold ? "gold" : undefined} asWritten>{n.text}</Chip>)}
                    {r.status && <PaidChip status={r.status} />}
                    {editable && (everyoneCosts.length > 0 || r.waived) && (
                      <WaiverControl matchId={id} playerId={r.player_id} playerName={r.name} waived={r.waived} effect={waiveEffect(r.player_id)} />
                    )}
                  </div>
                  {[r.paidText, r.reviewText, ...r.extras, r.upfrontText].filter(Boolean).map((t) => (
                    <p key={t} className="mt-1 text-xs text-muted">{t}</p>
                  ))}
                  {r.netText && <p className="mt-1 text-xs font-semibold text-ink" data-testid="net-line">{r.netText}</p>}
                  {(proofsBy.get(r.player_id) ?? []).map((url, i, all) => (
                    <p key={url} className="mt-1" data-testid="match-proof">
                      <ProofView url={url} variant="link" label={all.length > 1 ? `View screenshot ${i + 1}` : "View screenshot"} />
                    </p>
                  ))}
                </div>
                <div className="text-right">
                  {r.amount !== undefined && <span className="numerals text-lg font-bold">{formatRupees(r.amount)}</span>}
                  {r.partText && <p className="mt-0.5 max-w-[9rem] text-xs text-muted">{r.partText}</p>}
                </div>
              </div>
            </li>
          ))}
        </ul>


        {(archived || adjustments.length > 0) && (
          <>
            <SectionTitle action={captain && archived && !team.closed_at && (
              <AdjustmentForm matchId={id} originalTotal={total} collectorId={team.treasurer_id ?? team.captain_id}
                players={participants.map((p) => ({ player_id: p.player_id, name: name(p.player_id), waived: p.waived }))
                  .sort((a, b) => byName(a.name, b.name))}
                people={roster.filter((r) => r.member_status === "active").map((r) => ({ player_id: r.player_id, name: r.full_name }))} />
            )}>
              Adjustments<Tip id="adjustment" label="adjustments" />
            </SectionTitle>
            {adjustments.length === 0 ? (
              <p className={`${ui.card} p-4 text-sm text-muted`}>
                {captain ? "Forgot a cost, or got money back? Add it here with a reason. Players are told on WhatsApp." : "None. Extra costs or refunds the captain adds show here."}
              </p>
            ) : (
              <AdjustmentList items={adjustments} matchId={id} captain={captain} admin={Boolean(adminUnlocked)} />
            )}
          </>
        )}

        {manager && !draft && !archived && (
          <div className={`${ui.card} mt-8 p-4`}>
            <p className="text-sm text-muted">
              This match is finalized and locked, so the dues players see can&apos;t change. Spotted a mistake? Reopen it,
              fix it, and finalize again. It archives by itself 14 days after finalizing; after that, fixes are added as adjustments.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionForm action={reopenMatch} className="contents">
                <input type="hidden" name="match" value={id} />
                <input type="hidden" name="team" value={team.id} />
                <ConfirmSubmit label="Reopen to make changes" confirmLabel="Reopen"
                  question="Its dues disappear until you finalize again. Payments already made stay. Late days still count from the first finalize."
                  className={ui.buttonSmall} confirmClassName={ui.buttonSmallPrimary} />
              </ActionForm>
              {captain && unpaid.length === 0 && (
                <ActionForm action={archiveMatch} className="contents" floating success="Match archived.">
                  <input type="hidden" name="match" value={id} />
                  <ConfirmSubmit label="Archive now" confirmLabel="Archive"
                    question="Everyone has paid. It can't be reopened after this; fixes become adjustments."
                    className={ui.buttonSmall} confirmClassName={ui.buttonSmallPrimary} />
                </ActionForm>
              )}
            </div>
          </div>
        )}

        {adminAccount && !draft && (
          <div className={`${ui.card} mt-4 p-4`}>
            <p className="font-bold">Match PDF</p>
            <p className="mt-1 text-sm text-muted">
              Costs, each player&apos;s share, what they&apos;ve paid and when, and what&apos;s left. With a reference number and a QR code
              anyone can scan to check it. Only you can download it for now.
            </p>
            {pdfError && <p className={`${ui.error} mt-3`} role="alert">{pdfError}</p>}
            {adminUnlocked ? (
              <DownloadPdfButton matchId={id} />
            ) : (
              <Link href="/admin" className={`${ui.buttonSmall} mt-3`}>Confirm it&apos;s you in Admin first</Link>
            )}
          </div>
        )}

        {log.length > 0 && <MatchLog lines={log} />}

        <p className="mt-8 text-center">
          <Link href={`/report?match=${id}`} prefetch={false} className="text-sm font-semibold text-muted underline underline-offset-2">Report a problem with this match</Link>
        </p>

        {match.short_id && (
          <p className="mt-6 text-center text-xs text-faint">Match ID <span className="label-mono select-all">{match.short_id}</span></p>
        )}

        {editable && (
          <ActionForm action={deleteMatch} className="mt-4 flex justify-center">
            <input type="hidden" name="match" value={id} />
            <input type="hidden" name="team" value={team.id} />
            <ConfirmSubmit label="Delete this draft match" confirmLabel="Delete" question="This can't be undone."
              className="text-sm font-semibold text-owe underline-offset-2 hover:underline" />
          </ActionForm>
        )}
      </main>

      {!manager && myLeft !== null && myLeft > 0 && !draft && (
        <BottomAction>
          {/* Owner, 16 Dec 2026: once what's left is all In Review, the button rests as "In Review". */}
          {progress.get(id)?.my_in_review ? (
            // Owner, 16 Dec 2026: clearer in light mode: amber edge, a filled clock and what it's waiting for.
            <span aria-disabled="true" data-testid="match-in-review"
              className="flex min-h-14 w-full items-center justify-center gap-3 rounded-full border-[1.5px] border-bail bg-gold-soft px-5 py-2 text-gold-ink shadow-[0_14px_26px_-18px_rgb(226_174_52/0.9)]">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-bail text-white" aria-hidden>
                <ClockIcon size={17} strokeWidth={2.4} />
              </span>
              <span className="text-left leading-tight">
                <b className="block text-base font-semibold" data-testid="match-in-review-label">In Review</b>
                <span className="block text-xs font-medium opacity-80">{formatRupees(myLeft)} sent. Waiting for {treasurer?.full_name.split(" ")[0] ?? "your captain"} to approve</span>
              </span>
            </span>
          ) : (
            <Link href={`/teams/${team.id}/pay`} className={ui.button}>
              Pay {formatRupees(myLeft)} <ArrowIcon size={18} strokeWidth={2.2} />
            </Link>
          )}
        </BottomAction>
      )}
      {manager && (
        <BottomAction>
          {draft ? (
            <ActionForm action={finalizeMatch} className="space-y-2">
              <input type="hidden" name="match" value={id} />
              <input type="hidden" name="team" value={team.id} />
              <ConfirmSubmit
                label={expenses.length === 0 ? "Add costs to finalize" : `Finalize and share dues`}
                confirmLabel="Finalize"
                question="Dues go live for everyone, and players get their QR code on WhatsApp. You can reopen it to fix mistakes."
                className={ui.button}
                sheet={{ title: "Finalize this match?", pending: "Finalizing…" }}
              />
            </ActionForm>
          ) : (
            reminderText ? (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <a href={waLink(reminderText)} target="_blank" rel="noopener noreferrer" className={`${ui.buttonWhatsApp} whitespace-nowrap !gap-1.5 !px-3`}>
                  <WhatsAppIcon size={20} /> Remind unpaid ({unpaid.length})
                </a>
                <a href={waLink(shareText)} target="_blank" rel="noopener noreferrer" className={`${ui.buttonGhost} w-auto px-4`}
                  aria-label="Share all dues on WhatsApp">
                  Share all
                </a>
              </div>
            ) : (
              <a href={waLink(shareText)} target="_blank" rel="noopener noreferrer" className={ui.buttonWhatsApp}>
                <WhatsAppIcon size={20} /> Share dues on WhatsApp
              </a>
            )
          )}
        </BottomAction>
      )}
    </>
  );
}

/** Whether this player has paid his share of this match (payments clear the oldest match first). */
function PaidChip({ status }: { status: PaidStatus }) {
  return <Chip tone={PAID_LOOK[status].tone}>{PAID_LOOK[status].text}</Chip>;
}
