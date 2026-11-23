import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import Link from "next/link";
import { HeaderBell } from "@/components/HeaderBell";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Avatar, BottomAction, Chip, EmptyState, HeroCard, SectionTitle, TeamBadge, skyPill } from "@/components/kit";
import { CountUp } from "@/components/CountUp";
import { ArrowIcon, BackIcon, CATEGORY_META, ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getAdjustments, getMatch, getMatchDetail, getMatchProgress, getMe, getRoster, getTeam, isArchived, roleOf } from "@/lib/data";
import { archiveMatch } from "@/lib/actions/adjustments";
import { AdjustmentForm } from "./AdjustmentForm";
import { AdjustmentList } from "./Adjustments";
import { deleteMatch, finalizeMatch, reopenMatch } from "@/lib/actions/matches";
import { formatRupees } from "@/lib/money/split";
import { longDate, matchTitle } from "@/lib/format";
import { matchReminderText, matchShareText, waLink } from "@/lib/share";
import { WaiverControl } from "./WaiverControl";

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
  const [team, roster, adjustments, progress, paidRows] = await Promise.all([
    getTeam(supabase, match.team_id), getRoster(supabase, match.team_id),
    match.status === "finalized" ? getAdjustments(supabase, id) : Promise.resolve([]),
    // What's left for me to pay on this match (for the pinned Pay button).
    match.status === "finalized" ? getMatchProgress(supabase, match.team_id) : Promise.resolve(new Map()),
    // Everyone who played sees whether each player has paid his share of this match.
    match.status === "finalized"
      ? supabase.rpc("match_paid_status", { p_match: id }).then(({ data }) => (data ?? []) as { player_id: string; status: PaidStatus }[])
      : Promise.resolve([] as { player_id: string; status: PaidStatus }[]),
  ]);
  const paidStatus = new Map(paidRows.map((r) => [r.player_id, r.status]));
  if (!team) notFound();

  const manager = canManage(team, me);
  const captain = roleOf(team, me) === "captain";
  const draft = match.status === "draft";
  // Archived: locked for good; fixes are added as adjustments.
  const archived = isArchived(match);
  // Finalized matches are locked; a manager reopens them to fix mistakes.
  const editable = manager && draft;
  const names = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const name = (pid: string) => names.get(pid) ?? "Former player";
  const photos = new Map(roster.map((r) => [r.player_id, r.avatar_url]));
  // The match's own costs (adjustments are listed on their own, below).
  const costs = expenses.filter((e) => !e.adjustment_id);
  const total = costs.reduce((s, e) => s + e.amount_paise, 0);

  const perPlayer = new Map<string, number>();
  for (const s of shares) perPlayer.set(s.player_id, (perPlayer.get(s.player_id) ?? 0) + s.amount_paise);
  const reduced = new Set(shares.filter((s) => s.adjustment === "fixed").map((s) => s.player_id));
  const myShare = me ? perPlayer.get(me) : undefined;
  const sharersOf = (eid: string) => shares.filter((s) => s.expense_id === eid);
  const paying = participants.filter((p) => !p.waived).length;
  // "How we got your share": each cost, what it was divided by, and my part of it.
  const myLines = me && myShare !== undefined
    ? costs
        .map((e) => {
          const mine = shares.find((x) => x.expense_id === e.id && x.player_id === me);
          if (!mine) return null;
          // Players only see their own shares, so the divisor is shown only when it's an even split among
          // everyone who paid (rounding to the paisa allowed); otherwise just "shared".
          const even = e.split_type === "all" && paying > 0 && Math.abs(mine.amount_paise * paying - e.amount_paise) <= paying;
          return {
            id: e.id, label: e.description || CATEGORY_META[e.category].label, category: e.category,
            amount: e.amount_paise, mine: mine.amount_paise,
            how: mine.adjustment === "fixed" ? "fixed amount" : e.split_type === "single" ? "just you" : even ? `÷ ${paying}` : "shared",
          };
        })
        .filter((l): l is NonNullable<typeof l> => l !== null)
    : [];
  // Where the match money went, for the cost bar (largest first).
  const byCategory = [...costs.reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount_paise), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]);
  const myLeft = progress.get(id)?.my_left_paise ?? null;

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

  function splitLabel(e: (typeof expenses)[number]) {
    const ss = sharersOf(e.id);
    if (e.split_type === "single") return `${ss[0] ? name(ss[0].player_id) : "One player"} only`;
    const payingCount = ss.filter((s) => s.amount_paise > 0).length;
    return e.split_type === "all" ? `Split among ${payingCount}` : `${payingCount} of ${participants.length} players`;
  }

  return (
    <>
      {/* The fixture on the sky: both crests, big, with the match's state between them. */}
      <header className="sky pb-24">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex min-h-12 items-center justify-between gap-3">
            <Link href={`/teams/${team.id}`} aria-label="Back" className="sky-btn -ml-1"><BackIcon size={22} /></Link>
            <span className="flex items-center gap-2">
              <HeaderBell />
              {editable && <Link href={`/matches/${id}/edit`} className={skyPill}>Edit</Link>}
            </span>
          </div>
          <p className="label-mono mt-2 text-center text-ink/70">{longDate(match.match_date)}{match.venue ? ` · ${match.venue}` : ""}</p>
          <div className="mt-4 flex items-start justify-between gap-2">
            <span className="flex w-28 flex-col items-center gap-2 text-center text-sm font-semibold">
              <TeamBadge name={team.name} logoUrl={team.logo_url} size={64} />
              <span className="line-clamp-1">{team.name}</span>
            </span>
            <span className="flex flex-col items-center gap-2 pt-3">
              <h1 className="font-display text-2xl font-light text-ink/80"><span className="sr-only">{matchTitle(match)}</span><span aria-hidden>vs</span></h1>
              {draft ? <span className="inline-flex items-center"><Chip tone="gold">Draft, not shared yet</Chip><Tip id="draft" label="a draft" /></span>
                : archived ? <span className="inline-flex items-center"><Chip>Archived</Chip><Tip id="archived" label="archived" /></span>
                : <Chip tone="green">Finalized</Chip>}
            </span>
            <span className="flex w-28 flex-col items-center gap-2 text-center text-sm font-semibold">
              <TeamBadge name={match.opponent ?? "TBD"} tone="blue" size={64} />
              <span className="line-clamp-1">{match.opponent ?? "Opponent"}</span>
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
          <p className="mt-2 text-sm text-muted">{paying < participants.length ? `${participants.length - paying} waived` : "Nobody waived"}</p>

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
          Costs
        </SectionTitle>
        {costs.length === 0 ? (
          <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
            {costs.map((e) => {
              const meta = CATEGORY_META[e.category];
              const Icon = meta.icon;
              const row = (
                <>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-turf text-pitch">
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

        <SectionTitle>{manager ? "Who owes what" : "Who pays what"}<Tip id="shares" label="waived, reduced and paid" /></SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`}>
          {participants
            .slice()
            .sort((a, b) => name(a.player_id).localeCompare(name(b.player_id)))
            .map((p) => {
              const amount = perPlayer.get(p.player_id);
              return (
                <li key={p.player_id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={name(p.player_id)} src={photos.get(p.player_id)} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {name(p.player_id)}
                        {p.player_id === me && <span className="text-muted"> (you)</span>}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {p.waived && <Chip tone="gold">Waived{p.waive_reason ? `: ${p.waive_reason}` : ""}</Chip>}
                        {reduced.has(p.player_id) && <Chip>Reduced fee</Chip>}
                        {paidStatus.has(p.player_id) && <PaidChip status={paidStatus.get(p.player_id)!} />}
                        {editable && <WaiverControl matchId={id} playerId={p.player_id} waived={p.waived} />}
                      </div>
                    </div>
                    {amount !== undefined && <span className="numerals text-lg font-bold">{formatRupees(amount)}</span>}
                  </div>
                </li>
              );
            })}
        </ul>

        {(archived || adjustments.length > 0) && (
          <>
            <SectionTitle action={captain && archived && !team.closed_at && (
              <AdjustmentForm matchId={id} originalTotal={total} collectorId={team.treasurer_id ?? team.captain_id}
                players={participants.map((p) => ({ player_id: p.player_id, name: name(p.player_id), waived: p.waived }))
                  .sort((a, b) => a.name.localeCompare(b.name))}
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
              <form method="post" action={`/api/statements/${id}`} className="mt-3">
                <button className={ui.buttonSmall}>Download match PDF</button>
              </form>
            ) : (
              <Link href="/admin" className={`${ui.buttonSmall} mt-3`}>Confirm it&apos;s you in Admin first</Link>
            )}
          </div>
        )}

        {editable && (
          <ActionForm action={deleteMatch} className="mt-8 flex justify-center">
            <input type="hidden" name="match" value={id} />
            <input type="hidden" name="team" value={team.id} />
            <ConfirmSubmit label="Delete this draft match" confirmLabel="Delete" question="This can't be undone."
              className="text-sm font-semibold text-owe underline-offset-2 hover:underline" />
          </ActionForm>
        )}
      </main>

      {!manager && myLeft !== null && myLeft > 0 && !draft && (
        <BottomAction>
          <Link href={`/teams/${team.id}/pay`} className={ui.button}>
            Pay {formatRupees(myLeft)} <ArrowIcon size={18} strokeWidth={2.2} />
          </Link>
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
                question="Dues go live for everyone."
                className={ui.button}
                confirmClassName={`${ui.button} w-auto px-6`}
              />
            </ActionForm>
          ) : (
            reminderText ? (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <a href={waLink(reminderText)} target="_blank" rel="noopener noreferrer" className={ui.buttonWhatsApp}>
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

/** Colours for each cost on the dark card (readable on it in both themes). */
const COST_COLOURS = ["#ff8fb8", "#ffc978", "#7febc4", "#8faeff", "#c79bff", "#f7a072", "#9be7ff"];

type PaidStatus = "paid" | "review" | "part" | "unpaid" | "collector";

/** Whether this player has paid his share of this match (payments clear the oldest match first). */
function PaidChip({ status }: { status: PaidStatus }) {
  const look = {
    paid: { tone: "green", text: "Paid" },
    review: { tone: "gold", text: "In Review" },
    part: { tone: "neutral", text: "Part paid" },
    unpaid: { tone: "red", text: "Not paid" },
    collector: { tone: "neutral", text: "Collects" },
  } as const;
  return <Chip tone={look[status].tone}>{look[status].text}</Chip>;
}
