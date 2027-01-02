import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Avatar, BottomAction, Chip, ListHeading, EmptyState, SectionTitle } from "@/components/kit";
import { BendGlass } from "@/components/BendGlass";
import { Ground, GroundSheet } from "@/components/Ground";
import { Board, COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { MoreMenu } from "@/components/MoreMenu";
import { Tabs } from "@/components/Tabs";
import { ArchiveIcon, CATEGORY_META, ChevronDownIcon, ChevronIcon, ClockIcon, PaidIcon, PlusIcon, RefreshIcon, ReviewIcon, WhatsAppIcon } from "@/components/icons";
import { DownloadPdfButton } from "./DownloadPdfButton";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getAdjustments, getMatch, getMatchDetail, getMatchProgress, getMe, getRoster, getTeam, isArchived, roleOf } from "@/lib/data";
import { archiveMatch } from "@/lib/actions/adjustments";
import { lockLabel, matchSettled } from "@shared/matches";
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
import { payBackView, toPayBacks } from "@shared/pay-back";
import { PayBackDetails, PayBackRow, PayBackSign } from "./PayBack";
import { TIPS } from "@/lib/tips";
import { PAY_APP_LABEL } from "@shared/upi";
import { explainCosts, mySum, onlyMine, splitTable } from "@shared/split-explain";
import { mustAnswer } from "@/lib/server/answered";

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
  const [team, roster, adjustments, progress, payDetails, payBacks] = await Promise.all([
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
    // Who paid more upfront than his share, and how he was paid back (owner, 29 Dec 2026).
    match.status === "finalized" ? supabase.rpc("match_paybacks", { p_match: id }).then(({ data }) => toPayBacks(data)) : Promise.resolve(toPayBacks(null)),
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
  /** For the player's card: his role and Verified tick. */
  const who = new Map(roster.map((r) => [r.player_id, { role: r.role, verified: r.verified }]));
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

  /** For a player who paid upfront: the sign beside his amount and what a tap on it opens. */
  const payBack = (pid: string | null) => {
    const b = pid ? payBacks.get(pid) : undefined;
    return b ? { upfront: b.upfront_paise, ...payBackView(b, {
      you: pid === me, collector: treasurer?.full_name,
      costs: [...new Set(costs.filter((e) => e.paid_by === pid && e.amount_paise > 0).map((e) => e.description || CAT_LABEL[e.category]))],
    }) } : null;
  };

  // "How the split works" for everyone who played, once the match is finalized (owner, 10 Dec 2026).
  const explained = draft ? [] : explainCosts({ costs, shares, participants, name, me });
  const mine = draft ? null : mySum({ costs, shares, me, collects: treasurer?.player_id === me });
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

  const p = progress.get(id);
  const pdf = adminAccount && !draft;
  // Everyone else: "Coming Soon" once everyone has paid (owner, 2 Jan 2027). The PDF itself is still only the admin's.
  const pdfSoon = !pdf && !draft && matchSettled(p);
  const firstCaptain = captainName?.split(" ")[0] ?? "your captain";
  const collectorFirst = treasurer?.full_name.split(" ")[0] ?? "Your captain";
  const share = myShare ?? 0;
  // Extra costs or refunds added later are part of his share, but not of the cost lines above it.
  const added = share - myLines.reduce((t, l) => t + l.mine, 0);
  const inReview = payDetails.filter((d) => d.status === "review").length;
  const questioned = adjustments.some((a) => a.status === "questioned" && (captain || adminUnlocked));

  // The match's state, with an ⓘ that explains all four (owner, 24 Dec 2026).
  const stateTip = (current: string) => <Tip id="matchStates" label="each match state" current={current} inPill />;
  const stateChip = draft ? <Chip tone="gold">Draft, not shared yet {stateTip("Draft")}</Chip>
    : lock === "archived" ? <Chip>Archived {stateTip("Archived")}</Chip>
    : lock === "locked" ? <Chip tone="gold">Match Locked | Collecting {stateTip("Match Locked")}</Chip>
    : <Chip tone="green">Finalized {stateTip("Finalized")}</Chip>;

  const menu = (
    <MoreMenu title={matchTitle(match)}>
      {editable && <Link href={`/matches/${id}/edit`} className={ui.moreItem}>Edit Match Details</Link>}
      {table && <Link href={`/matches/${id}/split`} className={ui.moreItem}>Understand the Split Better</Link>}
      <Link href={`/report?match=${id}`} prefetch={false} aria-label="Report a problem with this match" className={ui.moreItem}>Report a Problem</Link>
      {pdf && (
        <div className="border-t border-line px-1.5 py-3.5">
          <p className="font-semibold">Match PDF</p>
          <p className="mt-1 text-sm text-muted">
            Costs, each player&apos;s share, what they&apos;ve paid and when, and what&apos;s left. With a reference number and a QR code
            anyone can scan to check it. Only you can download it for now.
          </p>
          {adminUnlocked ? (
            <DownloadPdfButton matchId={id} />
          ) : (
            <Link href="/admin" className={`${ui.buttonSmall} mt-3`}>Confirm it&apos;s you in Admin first</Link>
          )}
        </div>
      )}
      {pdfSoon && (
        <div className="flex items-center justify-between gap-3 border-t border-line px-1.5 py-3.5" data-testid="pdf-soon">
          <p className="font-semibold">Match PDF</p>
          {/* Full strength, not the faded "switched off" look: too light in Day mode (owner, 2 Jan 2027). */}
          <button type="button" disabled className={`${ui.buttonSmall} pointer-events-none disabled:opacity-100`}>Coming Soon</button>
        </div>
      )}
      {!editable && log.length > 0 && <MatchLog lines={log} />}
      {editable && (
        <ActionForm action={deleteMatch} className="border-t border-line px-1.5 py-1">
          <input type="hidden" name="match" value={id} />
          <input type="hidden" name="team" value={team.id} />
          <ConfirmSubmit label="Delete this draft match" confirmLabel="Delete" question="This can't be undone."
            className="min-h-[2.75rem] w-full text-left font-semibold text-owe" />
        </ActionForm>
      )}
    </MoreMenu>
  );

  // ---- What the tabs hold ----

  // His own sum. If he paid upfront: a sign, and the details on a tap (owner, 29 Dec 2026).
  const myBack = payBack(me);
  const sumCard = mine && (myBack ? (
    <div className={`${ui.card} mt-3 px-[1.125rem] py-3.5`} data-testid="my-sum">
      <PayBackRow>
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[15px] font-semibold">You paid <span className="numerals">{formatRupees(myBack.upfront)}</span> upfront</p>
          <PayBackSign label={myBack.label} done={myBack.done} who="you" />
          <PayBackDetails lines={myBack.lines} note={myBack.note} />
        </div>
      </PayBackRow>
    </div>
  ) : <p className={`${ui.card} mt-3 px-[1.125rem] py-3.5 text-[15px] font-semibold`} data-testid="my-sum">{mine.text}</p>);

  const scorecard = (
    <>
      {costs.length === 0 ? (
        <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
      ) : (
        <div className={`${ui.card} px-[1.125rem]`}>
          <ul className="divide-y divide-line" data-testid={explained.length ? "split-explained" : undefined}><Steady>
            {costs.map((e) => {
              const x = explained.find((c) => c.id === e.id);
              const meta = CATEGORY_META[e.category];
              const Icon = meta.icon;
              const row = (
                <>
                  {draft && <Icon size={22} className="shrink-0 text-muted" />}
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{e.description || meta.label}</span>
                    <span className="block break-words text-sm text-muted">Paid by {e.paid_by === me ? "you" : name(e.paid_by)}</span>
                    {/* Finalized: opening the cost says who shared it, so not twice (owner, 24 Dec 2026). */}
                    {!x && <span className="block break-words text-sm text-muted">{splitLabel(e)}</span>}
                  </span>
                  <span className="numerals shrink-0 text-[19px] font-medium">{formatRupees(e.amount_paise)}</span>
                </>
              );
              const line = "flex min-h-[4.5rem] items-center gap-3 py-3.5";
              return (
                <li key={e.id}>
                  {x ? (
                    // Finalized: the cost opens to show how it was split (owner, 10 Dec 2026).
                    <details className="group">
                      <summary className={`${line} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                        {row}
                        <ChevronDownIcon size={16} className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
                      </summary>
                      <div className="space-y-2 pb-4 text-[15px] text-muted"><Steady>
                        <p>{x.paidText}</p>
                        {x.sentences.map((t) => <p key={t}>{t}</p>)}
                        <ul className="divide-y divide-line rounded-2xl border border-line text-ink"><Steady>
                          {x.people.map((person) => (
                            <li key={person.player_id} className="flex items-start justify-between gap-3 px-3 py-2">
                              <span className="min-w-0">
                                <span className="block font-medium">{person.name}{person.you && <span className="text-muted"> (You)</span>}</span>
                                {person.note && <span className="block text-sm text-gold-ink">{person.note}</span>}
                              </span>
                              <b className="numerals shrink-0 font-semibold">{formatRupees(person.amount)}</b>
                            </li>
                          ))}
                        </Steady></ul>
                      </Steady></div>
                    </details>
                  ) : editable ? (
                    <Link href={`/matches/${id}/expenses/${e.id}`} className={`${line} transition active:opacity-70`}>
                      {row}
                      <ChevronIcon size={16} className="shrink-0 text-muted" />
                    </Link>
                  ) : <div className={line}>{row}</div>}
                </li>
              );
            })}
          </Steady></ul>
          <TotalLine label="Match total" paise={total} />
          {byCategory.length > 1 && (
            // Where the money went, largest first.
            <div className="border-t border-line pb-4 pt-3.5">
              <div className="flex h-[5px] gap-1" aria-hidden><Steady>
                {byCategory.map(([c, v], i) => <i key={c} className="rounded-full" style={{ flex: v, background: COST_COLOURS[i % COST_COLOURS.length] }} />)}
              </Steady></div>
              <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"><Steady>
                {byCategory.map(([c, v], i) => (
                  <li key={c} className="flex items-center gap-1.5">
                    <i aria-hidden className="h-2 w-2 rounded-full" style={{ background: COST_COLOURS[i % COST_COLOURS.length] }} />
                    {CATEGORY_META[c as keyof typeof CATEGORY_META].label} {Math.round((100 * v) / total)}%
                  </li>
                ))}
              </Steady></ul>
            </div>
          )}
        </div>
      )}
      {explained.length > 0 && <p className={NOTE}>Tap a cost to see how it was split.</p>}
      {explained.length > 0 && (manager || myLines.length === 0) && sumCard}
      {table && (
        // The whole match as a table, on its own page (owner, 23 Dec 2026).
        <p className="text-center">
          <Link href={`/matches/${id}/split`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-muted underline underline-offset-[3px]">Understand the Split Better</Link>
        </p>
      )}
    </>
  );

  /** Nothing under the name. */
  const bare = (r: ReturnType<typeof whoOwes>[number]) =>
    !r.notes.length && !r.paidText && !r.reviewText && !r.extras.length && !r.upfrontText && !r.netText && !proofsBy.get(r.player_id)?.length;
  const people = (
    <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} data-testid="who-owes">
      <Steady>{whoOwes({
        participants, expenses, shares, details: payDetails, name, me,
        adjustmentDates: new Map(adjustments.map((a) => [a.id, a.created_at])),
        appLabel: (app) => PAY_APP_LABEL[app],
        collector: treasurer ? { id: treasurer.player_id, name: treasurer.full_name } : null,
      }).map((r) => ({ r, back: payBack(r.player_id) })).map(({ r, back }) => (
        // Photo, name and amount start on the same line, however long the text under the name is; it goes around the amount
        // and then takes the full width (owner, 24 Dec 2026). Only a name: it stands beside the middle of the photo.
        <li key={r.player_id} className="relative flex min-h-[4.5rem] flex-wrap items-start gap-3 py-3.5" data-testid={`owes-${r.player_id}`}><PayBackRow>
          <Avatar name={r.name} src={photos.get(r.player_id)} size={44} />
          {/* On the smallest phones the Waive button gets its own line. */}
          <div className={`min-w-0 flex-1 ${editable ? "max-[359px]:basis-[calc(100%-3.5rem)]" : ""}`}><Steady>
            {/* While it's a draft, room for the Waive button beside the amount. */}
            <div className={`float-right ml-3 text-right ${editable ? "flex min-h-11 flex-col justify-center pr-[4.5rem] max-[359px]:pr-0" : ""}`}>
              {r.amount !== undefined && <span className="numerals text-[19px] font-medium leading-6">{formatRupees(r.amount)}</span>}
              {back ? <PayBackSign label={back.label} done={back.done} who={r.name} /> : r.status && <PaidSignal status={r.status} />}
              {r.partText && <p className="mt-0.5 max-w-[7.5rem] text-sm text-muted">{r.partText}</p>}
            </div>
            {/* Beside a long "To get", the name keeps a readable width or goes under it. */}
            <p className={`flex flex-wrap items-center gap-x-1 font-semibold ${back ? "min-w-[4.75rem]" : "min-w-0"} ${bare(r) ? "min-h-11" : ""}`}>
              {/* Tap the name for his Profile card (owner, 7 Dec 2026). */}
              {r.name === "Former player" ? <span className="truncate">{r.name}</span>
                : <PlayerName teamId={match.team_id} playerId={r.player_id} {...who.get(r.player_id)} name={r.name} className="!whitespace-normal break-words" />}
              {r.you && <span className="shrink-0 font-normal text-muted">(You)</span>}
            </p>
            {r.notes.map((n) => <p key={n.text} className={`break-words text-sm ${n.gold ? "text-gold-ink" : "text-muted"}`}>{n.text}</p>)}
            {[r.paidText, r.reviewText, ...r.extras, back ? `Paid ${formatRupees(back.upfront)} upfront` : r.upfrontText].filter(Boolean).map((t) => <p key={t} className="text-sm text-muted">{t}</p>)}
            {r.netText && !back && <p className="text-sm font-semibold" data-testid="net-line">{r.netText}</p>}
            {(proofsBy.get(r.player_id) ?? []).map((url, i, all) => (
              <p key={url} className="mt-1" data-testid="match-proof">
                <ProofView url={url} variant="link" label={all.length > 1 ? `View screenshot ${i + 1}` : "View screenshot"} />
              </p>
            ))}
          </Steady></div>
          {editable && (everyoneCosts.length > 0 || r.waived) && (
            <WaiverControl matchId={id} playerId={r.player_id} playerName={r.name} waived={r.waived} effect={waiveEffect(r.player_id)} />
          )}
          {back && <PayBackDetails lines={back.lines} note={back.note} />}
        </PayBackRow></li>
      ))}
    </Steady></ul>
  );
  const sharesTip = <Tip label="waived, reduced and paid" content={payBacks.size === 0 ? TIPS.shares : { ...(TIPS.shares as { terms: { term: string; text: string }[] }),
    terms: [...(TIPS.shares as { terms: { term: string; text: string }[] }).terms, { term: "Paid back / To get", text: "he paid more upfront than his share. Tap it to hide or show the details." }] }} />;
  const waivers = waiverSummary === "Nobody waived" ? null : waiverSummary;
  // Above the list of players, for everyone: "11 Players" and "1 waived (i)".
  const waivedHeading = (
    <ListHeading className="mb-2.5" testId="waived-line" side={<>{waivers ?? "Waived, reduced and paid"}{sharesTip}</>}>
      {participants.length} {participants.length === 1 ? "Player" : "Players"}
    </ListHeading>
  );

  const adjusted = (archived || adjustments.length > 0) && (
    <>
      <SectionTitle action={captain && archived && !team.closed_at && (
        <AdjustmentForm matchId={id} originalTotal={total} collectorId={team.treasurer_id ?? team.captain_id}
          players={participants.map((x) => ({ player_id: x.player_id, name: name(x.player_id), waived: x.waived }))
            .sort((a, b) => byName(a.name, b.name))}
          people={roster.filter((r) => r.member_status === "active").map((r) => ({ player_id: r.player_id, name: r.full_name }))} />
      )}>
        Adjustments<Tip id="adjustment" label="adjustments" />
      </SectionTitle>
      {adjustments.length === 0 ? (
        <p className={`${ui.card} px-[1.125rem] py-4 text-[15px] text-muted`}>
          {captain ? "Forgot a cost, or got money back? Add it here with a reason. Players are told on WhatsApp." : "None. Extra costs or refunds the captain adds show here."}
        </p>
      ) : (
        <AdjustmentList items={adjustments} myName={onlyMine(roster, me)} matchId={id} captain={captain} admin={Boolean(adminUnlocked)} />
      )}
    </>
  );

  const canArchive = captain && unpaid.length === 0;
  const adjustTab = (
    <div className="[&>*:first-child]:mt-0">
      {adjusted}
      {!archived && (
        <>
          {adjustments.length === 0 && <p className={NOTE}>Forgot a cost, or got money back? Once the match is archived, add it here with a reason. Players are told on WhatsApp.</p>}
          {/* Side by side when there are two (owner, 30 Dec 2026): the quiet one to change it, the dark one to close it for good. */}
          <div className={`mt-4 grid gap-2.5 ${canArchive ? "grid-cols-2" : ""}`} data-testid="match-choices">
            <ActionForm action={reopenMatch} className="min-w-0 text-center">
              <input type="hidden" name="match" value={id} />
              <input type="hidden" name="team" value={team.id} />
              <ConfirmSubmit label={canArchive ? "Reopen" : "Reopen to Make Changes"} icon={<RefreshIcon size={19} />} confirmLabel="Reopen"
                question="Its dues disappear until you finalize again. Payments already made stay. Late days still count from the first finalize."
                sheet={{ title: "Reopen This Match?", pending: "Reopening…" }} className={`${ui.buttonGhost} !px-2.5 !normal-case`} />
            </ActionForm>
            {canArchive && (
              <ActionForm action={archiveMatch} className="min-w-0 text-center" floating success="Match archived.">
                <input type="hidden" name="match" value={id} />
                <ConfirmSubmit label="Archive Now" icon={<ArchiveIcon size={19} />} confirmLabel="Archive"
                  question="Everyone has paid. It can't be reopened after this; fixes become adjustments."
                  sheet={{ title: "Archive This Match?", pending: "Archiving…" }} className={`${ui.button} whitespace-nowrap !px-2.5 !normal-case`} />
              </ActionForm>
            )}
          </div>
          <p className={NOTE}>
            This match is finalized and locked, so the dues players see can&apos;t change. Spotted a mistake? Reopen it,
            fix it, and finalize again. It archives by itself 14 days after finalizing.
          </p>
        </>
      )}
    </div>
  );

  // His own costs, line by line; the lines and the total always add up.
  const shareTab = (
    <>
      <div className={`${ui.card} px-[1.125rem]`} data-testid="my-share">
        <ul className="divide-y divide-line"><Steady>
          {myLines.map((l) => (
            <li key={l.id} className="flex min-h-[4.5rem] items-center gap-3 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{l.label}</span>
                <span className="block break-words text-sm text-muted">
                  {l.how === "just you" ? "Just you" : <><span className="numerals">{formatRupees(l.amount)}</span> {l.how.replace(/^S/, "s")}</>}
                </span>
              </span>
              <span className="numerals shrink-0 text-[19px] font-medium">{formatRupees(l.mine)}</span>
            </li>
          ))}
          {added !== 0 && (
            <li className="flex min-h-[4.5rem] items-center gap-3 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Added After the Match</span>
                <span className="block text-sm text-muted">Extra costs and refunds, listed below</span>
              </span>
              <span className="numerals shrink-0 text-[19px] font-medium">{added < 0 ? "−" : ""}{formatRupees(Math.abs(added))}</span>
            </li>
          )}
        </Steady></ul>
        <TotalLine label="Your share" paise={share} />
      </div>
      {mine && mine.upfront > 0 && !draft && sumCard}
      <p className={NOTE}>{draft ? "Costs can still change. You owe nothing until your captain finalizes the match." : `Looks wrong? Ask ${firstCaptain}, or report it from the menu at the top.`}</p>
      {adjusted}
    </>
  );

  const squadTab = (
    <>
      {!draft && p && p.players_due > 0 && (
        <div className="mx-1.5 mb-4" data-testid="squad-paid">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-medium">
            <b className="numerals text-[2rem] font-light leading-none tracking-[-0.04em]">
              {p.players_due > 1 && p.players_paid === p.players_due ? `All ${p.players_due}` : `${p.players_paid} of ${p.players_due}`}
            </b>
            {p.players_due === 1 ? " player has paid" : " players have paid"}
          </p>
          <p className="mt-1.5 text-[15px] text-muted">{collectorFirst} collects the money for this match</p>
        </div>
      )}
      <h2 className="sr-only">Who pays what</h2>
      {waivedHeading}
      {people}
    </>
  );

  // ---- The page ----

  // The ground's own line takes its height from the free photo below, so nothing else moves.
  const head = ([share, less]: [number, number]) => (
    <GroundHead back={`/teams/${team.id}`} actions={menu} space={[share, less + 10 + (match.venue ? 23 : 0)]}>
      <p className={`${PHOTO_LINE} pt-3.5`}>{team.name}</p>
      <h1 className={`${PHOTO_TITLE} !text-[2.75rem]`}>{matchTitle(match)}</h1>
      <div className="pb-2.5">
        <p className={`${PHOTO_LINE} mt-1`}>{longDate(match.match_date)}</p>
        {match.venue && <p className={PHOTO_LINE}>{match.venue}</p>}
        {!(manager && draft) && <p className="mt-2">{stateChip}</p>}
      </div>
    </GroundHead>
  );
  const notices = (
    <>
      {pdfError && <p className={`${ui.error} mb-3`} role="alert">{pdfError}</p>}
      {justFinalized && !draft && (
        <p className={`${ui.success} mb-3`} role="status">Match finalized. Dues are live; share them with the team.</p>
      )}
    </>
  );
  const matchId = match.short_id && (
    <p className="mt-6 text-center text-[15px] text-muted">Match ID : <span className="numerals select-all">{match.short_id}</span></p>
  );
  const played = myLines.length > 0 || added !== 0;

  if (manager && !draft) {
    // The captain or treasurer, once the dues are shared.
    const shareDues = waLink(shareText);
    return (
      <>
        <GroundPreload photo="stumps" />
        <Ground photo="stumps" height={110.26} room={100} top={<>
          {head([62, 190])}
          <div className={`${COLUMN} pb-[1.125rem]`}>
            <Board facts={[
              { label: "To Collect", value: formatRupees(Math.max(0, (p?.due_paise ?? 0) - (p?.paid_paise ?? 0))) },
              { label: "Paid", value: p && p.players_due > 0 ? `${p.players_paid} of ${p.players_due}` : "–" },
              { label: "In Review", value: inReview > 0 ? inReview : "None", href: `/teams/${team.id}/payments` },
            ]} />
            <div className="mt-3 flex gap-2.5" data-testid="match-actions"><Steady>
              {reminderText ? (
                <>
                  <a href={waLink(reminderText)} target="_blank" rel="noopener noreferrer" className={ui.photoButton}
                    aria-label={`Remind ${unpaid.length} unpaid on WhatsApp`}>
                    <WhatsAppIcon size={20} /> Remind <span className="numerals">{unpaid.length}</span>
                  </a>
                  <a href={shareDues} target="_blank" rel="noopener noreferrer" className={ui.photoGlass} aria-label="Share dues on WhatsApp">
                    <BendGlass className="glass-button rounded-full" /><span className="relative">Share dues</span>
                  </a>
                </>
              ) : (
                <a href={shareDues} target="_blank" rel="noopener noreferrer" className={ui.photoButton} aria-label="Share dues on WhatsApp">
                  <WhatsAppIcon size={20} /> Share dues
                </a>
              )}
            </Steady></div>
          </div>
        </>}>
          <GroundSheet>
            <PageMain className={COLUMN}>
              <Tabs key="shared" label="Match sections" before={notices} after={matchId} initial={questioned ? "adjust" : undefined} items={[
                { id: "owes", label: "Who Owes", content: (
                  <>
                    <h2 className="sr-only">Who owes what</h2>
                    {waivedHeading}
                    {people}
                  </>
                ) },
                { id: "scorecard", label: "Cost Split", content: scorecard },
                { id: "adjust", label: "Adjust", content: adjustTab },
              ]} />
            </PageMain>
          </GroundSheet>
        </Ground>
      </>
    );
  }

  if (editable) {
    // The captain or treasurer, while the costs go in.
    return (
      <>
        <GroundPreload photo="stumps" />
        <Ground photo="stumps" height={110.26} room={96} top={<>
          {head([62, 168])}
          <div className={`${COLUMN} pb-[5.125rem]`}>
            <Board facts={[
              { label: "Match Cost", value: formatRupees(total) },
              { label: "Played", value: participants.length },
              { label: "Status", value: <span className="inline-flex items-center">Draft<Tip id="matchStates" label="each match state" current="Draft" /></span> },
            ]} />
          </div>
        </>}>
          <Tabs key="draft" onPhoto label="Match sections" before={notices} items={[
            { id: "costs", label: "Costs", content: (
              <>
                <h2 className="sr-only">Match costs</h2>
                {scorecard}
                <Link href={`/matches/${id}/expenses/new`} className={`${ui.buttonGhost} mt-3.5`}><PlusIcon size={20} /> Add cost</Link>
              </>
            ) },
            { id: "shares", label: "Shares", content: (
              <>
                <h2 className="sr-only">Who owes what</h2>
                {waivers && <p className="mx-1.5 mb-3 text-muted">{waivers}</p>}
                {people}
                <p className={NOTE}>Waive lets a player off the ground, balls and umpire for this match.{sharesTip}</p>
              </>
            ) },
            { id: "log", label: "Log", content: (
              <>
                {log.length > 0 ? <MatchLog lines={log} open /> : <EmptyState title="Nothing here yet" />}
                <p className={NOTE}>Only the captain, treasurer and admin see this.</p>
              </>
            ) },
          ]} after={<>
            <ActionForm action={finalizeMatch} className="mt-5 space-y-2">
              <input type="hidden" name="match" value={id} />
              <input type="hidden" name="team" value={team.id} />
              <ConfirmSubmit
                label={expenses.length === 0 ? "Add costs to finalize" : "Slide to Share Dues"}
                confirmLabel="Finalize"
                question="Dues go live for everyone, and players get their QR code on WhatsApp. You can reopen it to fix mistakes."
                className={ui.buttonGhost} slide={expenses.length > 0 ? { pending: "Sharing Dues…", saved: "Dues Shared" } : undefined}
                sheet={{ title: "Finalize this match?", pending: "Finalizing…" }}
              />
            </ActionForm>
            <p className={NOTE} data-testid="share-note">{expenses.length > 0
              ? "Everyone sees their share, and players get their QR code on WhatsApp. You can reopen it later to fix a mistake."
              : "Players owe nothing until you do this. Add every cost first."}</p>
            {matchId}
          </>} />
        </Ground>
      </>
    );
  }

  // A player (or the admin looking in).
  const pay = myLeft !== null && myLeft > 0 && !draft;
  mustAnswer();
  return (
    <>
      <GroundPreload photo="stumps" />
      <Ground photo="stumps" height={110.26} room={105} top={<>{head([48, 40])}<div aria-hidden className="h-[4.375rem] shrink-0" /></>}>
        <Tabs key="player" onPhoto label="Match sections" before={notices} items={[
          ...(played ? [{ id: "share", label: "My Share", content: shareTab }] : []),
          { id: "scorecard", label: "Cost Split", content: <><h2 className="sr-only">Match costs</h2>{scorecard}{!played && adjusted}</> },
          { id: "squad", label: "Squad", content: squadTab },
        ]} after={<>
          {matchId}
          {pay && <div aria-hidden style={{ height: "var(--bottom-action, 4.5rem)" }} />}
        </>} />
      </Ground>
      {pay && (
        <BottomAction bare>
          {/* Owner, 16 Dec 2026: once what's left is all In Review, the button rests as "In Review". */}
          {p?.my_in_review ? (
            // Owner, 16 Dec 2026: clearer in light mode: amber edge, a filled clock and what it's waiting for.
            <span aria-disabled="true" data-testid="match-in-review"
              className="flex min-h-16 w-full items-center gap-3 rounded-full border-[1.5px] border-bail bg-gold-soft py-2 pl-2.5 pr-6 text-gold-ink shadow-[0_14px_26px_-18px_rgb(226_174_52/0.9)]">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bail text-white" aria-hidden>
                <ClockIcon size={21} strokeWidth={2.2} />
              </span>
              <span className="min-w-0 flex-1 text-left leading-tight">
                <b className="block text-base font-semibold" data-testid="match-in-review-label">In Review</b>
                <span className="block break-words text-[13px] font-medium opacity-80">Waiting for {treasurer?.full_name.split(" ")[0] ?? "your captain"} to approve</span>
              </span>
              <b className="numerals shrink-0 text-[21px] font-medium">{formatRupees(myLeft)}</b>
            </span>
          ) : (
            <div className="glass glass-dock flex items-center gap-3 rounded-full py-[7px] pl-6 pr-[7px]" data-testid="pay-bar">
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[13px] text-muted">You Owe</p>
                <p className="numerals text-[21px] font-medium">{formatRupees(myLeft)}</p>
              </div>
              <Link href={`/teams/${team.id}/pay`} aria-label={`Pay ${formatRupees(myLeft)}`}
                className="inline-flex min-h-[3.125rem] items-center justify-center rounded-full bg-cta px-7 text-[17px] font-[650] text-cta-ink transition active:scale-95">Pay</Link>
            </div>
          )}
        </BottomAction>
      )}
    </>
  );
}

/** A quiet centered line under a card. */
const NOTE = "mx-auto mt-3 max-w-[21rem] text-center text-[15px] text-muted";

/** The last line of a scorecard: what it adds up to. */
function TotalLine({ label, paise }: { label: string; paise: number }) {
  return (
    <p className="flex min-h-16 items-center justify-between gap-3 border-t border-line py-3 font-semibold">
      <span>{label}</span> <span className="numerals text-[25px] font-normal tracking-[-0.02em]">{formatRupees(paise)}</span>
    </p>
  );
}

/** Whether he has paid his share of this match, as a sign: a tick = Paid, a clock = In Review. */
function PaidSignal({ status }: { status: PaidStatus }) {
  const { text } = PAID_LOOK[status];
  return (
    <p className={`flex items-center justify-end gap-1 text-sm ${status === "paid" ? "text-pitch" : status === "review" ? "text-gold-ink" : "text-muted"}`}>
      {status === "paid" ? <PaidIcon size={18} /> : status === "review" ? <ReviewIcon size={18} /> : null}<span>{text}</span>
    </p>
  );
}
