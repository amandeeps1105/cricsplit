import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Modal, Pressable, Text, View } from "react-native";
import { longDate } from "@shared/format";
import { isArchived, lockLabel } from "@shared/matches";
import { byName, CAT_LABEL, COST_COLOURS, matchView, PAID_LOOK, whoOwes } from "@shared/match-view";
import { explainCosts, mySum, onlyMine, splitTable } from "@shared/split-explain";
import { UNDO_PICKS, WAIVE_PICKS, undoReasonProblem, waiverReasonProblem } from "@shared/waiver-reasons";
import { ProofView } from "@/components/Proof";
import { PAY_APP_LABEL } from "@shared/upi";
import { formatRupees } from "@shared/money/split";
import { matchReminderText, matchShareText, waLink } from "@shared/share";
import { AdjustmentForm, AdjustmentList } from "@/components/Adjustments";
import { HeaderBell } from "@/components/HeaderBell";
import { ArrowIcon, CATEGORY_META, ChevronIcon, ClockIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import {
  Avatar, BackButton, Body, Button, Card, Chip, ConfirmButton, EmptyState, ErrorText, CountUpAmount, HeroHeader, Hint, LabelMono, ListCard, Loading, ModalBackdrop, Note,
  ObsCard, PavilionScreen, SectionTitle, SkyPill, SmallButton, T, TeamBadge,
} from "@/components/pavilion";
import * as A from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadMatch, type MatchData } from "@/lib/data";
import { keys, refreshMatch, refreshTeam } from "@/lib/query";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";
import { ReportLink } from "@/components/ReportLink";
import { ReasonPicker } from "@/components/ReasonPicker";
import { ExplainedCost, SplitTableCard } from "@/components/SplitExplain";
import { PlayerName } from "@/components/PlayerCard";
import { MatchLog } from "@/components/MatchLog";

/** One match (src/app/matches/[id]/page.tsx): the fixture, its cost, the costs, who owes what. */
export default function MatchScreen() {
  const { id, finalized } = useLocalSearchParams<{ id: string; finalized?: string }>();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  useScreenTiming("/app/match/[id]", !!q.data);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar="none">
        <HeroHeader back title="Match" tall={false} />
        <Body><EmptyState title="Match not found">It may have been deleted, or you're not in this team.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={5} />;
  return <Match d={q.data} justFinalized={!!finalized} refetch={() => q.refetch()} />;
}

function Match({ d, justFinalized, refetch }: { d: MatchData; justFinalized: boolean; refetch: () => Promise<unknown> }) {
  const c = useColors();
  const { match, team, manager, captain, participants, myId } = d;
  const id = match.id;
  const draft = match.status === "draft";
  const archived = isArchived(match);
  // Archived only once everyone has paid; locked but collecting says so (website: src/app/matches/[id]/page.tsx).
  const lock = lockLabel(match, d.progress);
  const editable = manager && draft;
  const names = new Map(d.roster.map((r) => [r.player_id, r.full_name]));
  const name = (pid: string) => names.get(pid) ?? "Former player";
  const photos = new Map(d.roster.map((r) => [r.player_id, r.avatar_url]));
  const v = matchView({ expenses: d.expenses, shares: d.shares, participants, me: myId });
  const showMine = !manager && v.myShare !== undefined;
  const collector = d.roster.find((r) => r.player_id === (team.treasurer_id ?? team.captain_id));
  const after = () => refreshMatch(id, team.id);

  // "How the split works" and the split table for everyone, once the match is finalized (4r, 4u).
  const explained = draft ? [] : explainCosts({ costs: v.costs, shares: d.shares, participants, name, me: myId });
  const mine = draft ? null : mySum({ costs: v.costs, shares: d.shares, me: myId, collects: collector?.player_id === myId });
  const table = draft || !explained.length ? null : splitTable({ costs: v.costs, shares: d.shares, participants, name, me: myId });
  const captainName = d.roster.find((r) => r.player_id === team.captain_id)?.full_name;
  // "Waive match fee" covers only Everyone costs: say how much, and which (4r).
  const everyoneCosts = v.costs.filter((e) => e.split_type === "all");
  const waiveEffect = (pid: string) => {
    const mineShares = d.shares.filter((x) => x.player_id === pid && x.adjustment === "none" && everyoneCosts.some((e) => e.id === x.expense_id));
    const what = [...new Set(everyoneCosts.map((e) => CAT_LABEL[e.category]))].join(", ");
    const amount = mineShares.reduce((t, x) => t + x.amount_paise, 0);
    const rest = v.costs.some((e) => e.split_type !== "all") ? " Food, drinks and one-player costs still count." : "";
    return `Waives ${formatRupees(amount)} (${what}).${rest}`;
  };

  const shareText = matchShareText(CONFIG.site, {
    teamName: team.name, match, totalPaise: v.total, teamId: team.id, treasurerName: collector?.full_name,
    lines: participants.map((p) => {
      const amount = v.perPlayer.get(p.player_id) ?? 0;
      return {
        name: name(p.player_id), amountPaise: amount,
        note: p.waived ? (p.waive_reason ? `waived, ${p.waive_reason}` : "waived") : amount === 0 ? "waived" : v.reduced.has(p.player_id) ? "reduced" : undefined,
      };
    }),
  });
  const reminder = d.unpaid.length
    ? matchReminderText(CONFIG.site, { teamName: team.name, match, collectorName: collector?.full_name, teamId: team.id, unpaid: d.unpaid })
    : null;

  let footer: React.ReactNode = null;
  if (!manager && d.myLeft !== null && d.myLeft > 0 && !draft && d.myInReview) {
    // Sent and waiting (4ab): a resting pill, not a button; amber edge and a filled clock so it reads in light mode.
    footer = (
      <View accessibilityRole="text" accessibilityState={{ disabled: true }} testID="match-in-review"
        style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, borderRadius: 999,
          borderWidth: 1.5, borderColor: c.bail, backgroundColor: c.goldSoft, paddingHorizontal: 20, paddingVertical: 8 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.bail, alignItems: "center", justifyContent: "center" }}>
          <ClockIcon size={17} color="#ffffff" strokeWidth={2.4} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 16 }}>In Review</T>
          <T style={{ color: c.goldInk, opacity: 0.8, fontFamily: font.medium, fontSize: 12 }}>
            {`${formatRupees(d.myLeft)} sent. Waiting for ${collector?.full_name.split(" ")[0] ?? "your captain"} to approve`}
          </T>
        </View>
      </View>
    );
  } else if (!manager && d.myLeft !== null && d.myLeft > 0 && !draft) {
    footer = <Button title={`Pay ${formatRupees(d.myLeft)}`} iconAfter={<ArrowIcon size={18} strokeWidth={2.2} color={c.ctaInk} />} onPress={() => router.push(`/team/${team.id}/pay`)} testID="match-pay" />;
  } else if (manager && draft) {
    footer = <Finalize matchId={id} teamId={team.id} hasCosts={d.expenses.length > 0} />;
  } else if (manager) {
    footer = reminder ? (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button variant="whatsapp" title={`Remind unpaid (${d.unpaid.length})`} icon={<WhatsAppIcon size={20} color="#fff" />}
            onPress={() => Linking.openURL(waLink(reminder))} testID="remind-unpaid" />
        </View>
        <Button variant="ghost" title="Share all" onPress={() => Linking.openURL(waLink(shareText))} />
      </View>
    ) : (
      <Button variant="whatsapp" title="Share dues on WhatsApp" icon={<WhatsAppIcon size={20} color="#fff" />} onPress={() => Linking.openURL(waLink(shareText))} testID="share-dues" />
    );
  }

  return (
    <PavilionScreen testID="match-screen" onRefresh={refetch} tabBar="none" footer={footer}>
      {/* The fixture on the sky: both crests, big, with the match's state between them. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 96 }}>
        <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <BackButton />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <HeaderBell />
            {editable && <SkyPill title="Edit" onPress={() => router.push(`/match/${id}/edit`)} testID="edit-match" />}
          </View>
        </View>
        <LabelMono color={c.dark ? "rgba(242,244,247,0.7)" : "rgba(11,15,20,0.7)"} style={{ textAlign: "center", marginTop: 8 }}>
          {longDate(match.match_date)}{match.venue ? ` | ${match.venue}` : ""}
        </LabelMono>
        {/* Side columns share the space equally (76–112 wide), the middle grows to half the width (website); the
            status sits exactly under "vs", its ⓘ off to the side (owner, 17 Dec). */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginTop: 16 }}>
          <View style={{ flex: 1, flexBasis: 0, minWidth: 76, maxWidth: 112, alignItems: "center", gap: 8 }}>
            <TeamBadge name={team.name} logoUrl={team.logo_url} size={64} />
            <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14 }}>{team.name}</T>
          </View>
          <View style={{ alignItems: "center", gap: 8, paddingTop: 12, maxWidth: "50%", flexShrink: 1 }} testID="match-status">
            <Text accessibilityRole="header" accessibilityLabel={`${team.name} vs ${match.opponent ?? "Opponent"}`}
              style={{ color: c.ink, opacity: 0.8, fontFamily: font.light, fontSize: 24 }}>vs</Text>
            {draft ? <StatusChip tone="gold" tip={<InfoTip id="matchStates" label="each match state" current="Draft" />}>Draft, not shared yet</StatusChip>
              : lock === "archived" ? <StatusChip tip={<InfoTip id="matchStates" label="each match state" current="Archived" />}>Archived</StatusChip>
              : lock === "locked" ? <StatusChip tone="gold" tip={<InfoTip id="matchStates" label="each match state" current="Match Locked" />}>Match Locked | Collecting</StatusChip>
              : <StatusChip tone="green" tip={<InfoTip id="matchStates" label="each match state" current="Finalized" />}>Finalized</StatusChip>}
          </View>
          <View style={{ flex: 1, flexBasis: 0, minWidth: 76, maxWidth: 112, alignItems: "center", gap: 8 }}>
            <TeamBadge name={match.opponent ?? "TBD"} tone="blue" size={64} />
            <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14 }}>{match.opponent ?? "Opponent"}</T>
          </View>
        </View>
      </View>

      <Body>
        <ObsCard testID="match-card">
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
            <View>
              <LabelMono color={obs.muted}>{showMine ? "Your share" : "Match cost"}</LabelMono>
              <View style={{ marginTop: 8 }}><CountUpAmount paise={showMine ? v.myShare ?? 0 : v.total} size={42} color={obs.ink} testID="match-amount" /></View>
            </View>
            <View style={{ alignItems: "flex-end", paddingBottom: 4 }}>
              <LabelMono color={obs.muted}>Played</LabelMono>
              <Text style={{ color: obs.ink, fontFamily: font.light, fontSize: 24, marginTop: 6 }}>{participants.length}</Text>
            </View>
          </View>
          <T style={{ color: obs.muted, fontSize: 14, marginTop: 8 }}>
            {v.waiverSummary}
          </T>
          {!manager && v.myLines.length > 0 && (
            <View style={{ marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              <LabelMono color={obs.faint}>How we got {formatRupees(v.myShare ?? 0)}</LabelMono>
              <View style={{ marginTop: 6 }}>
                {v.myLines.map((l, i) => (
                  <View key={l.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 6 }}>
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COST_COLOURS[i % COST_COLOURS.length] }} />
                      <T numberOfLines={1} style={{ color: obs.muted, fontSize: 14, flexShrink: 1 }}>{l.description || CATEGORY_META[l.category].label}</T>
                      <LabelMono color={obs.faint} style={{ fontSize: 10 }}>{formatRupees(l.amount)} {l.how}</LabelMono>
                    </View>
                    <T style={{ color: obs.ink, fontFamily: font.semibold, fontSize: 14 }}>{formatRupees(l.mine)}</T>
                  </View>
                ))}
              </View>
            </View>
          )}
          {(manager || v.myLines.length === 0) && v.total > 0 && v.byCategory.length > 1 && (
            <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              <View style={{ flexDirection: "row", height: 8, gap: 4 }} accessibilityElementsHidden>
                {v.byCategory.map(([k, amt], i) => <View key={k} style={{ flex: amt, borderRadius: 4, backgroundColor: COST_COLOURS[i % COST_COLOURS.length] }} />)}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 10 }}>
                {v.byCategory.map(([k, amt], i) => (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COST_COLOURS[i % COST_COLOURS.length] }} />
                    <T style={{ color: obs.muted, fontSize: 12 }}>{CATEGORY_META[k].label} {Math.round((100 * amt) / v.total)}%</T>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ObsCard>

        {justFinalized && <View style={{ marginTop: 16 }}><Note tone="green" role="status">Match finalized. Dues are live; share them with the team below.</Note></View>}
        {editable && (
          <View style={{ marginTop: 16 }}>
            <Note>Players don't owe anything until you finalize. Add every cost first, then finalize to share the dues.</Note>
          </View>
        )}

        <SectionTitle right={editable ? <SmallButton title="Add cost" icon={<PlusIcon size={16} />} onPress={() => router.push(`/match/${id}/cost/new`)} testID="add-cost" /> : undefined}>
          Match costs
        </SectionTitle>
        {explained.length > 0 && <Hint style={{ marginTop: -4, marginBottom: 8 }}>Tap a cost to see how it was split.</Hint>}
        {v.costs.length === 0 ? (
          <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
        ) : (
          <ListCard label="Match costs">
            {v.costs.map((e, i) => {
              const meta = CATEGORY_META[e.category];
              const x = explained.find((k) => k.id === e.id);
              const row = (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i && !x ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: c.turf, alignItems: "center", justifyContent: "center" }}>
                    <meta.icon size={22} color={c.pitch} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 16 }}>{e.description || meta.label}</T>
                    <T numberOfLines={1} style={{ color: c.muted, fontSize: 14 }}>{v.splitLabel(e, name)}</T>
                    <T numberOfLines={1} style={{ color: c.muted, fontSize: 14 }}>Paid by <T style={{ color: c.ink, fontFamily: font.medium, fontSize: 14 }}>{e.paid_by === d.myId ? "you" : name(e.paid_by)}</T></T>
                  </View>
                  <T style={{ fontFamily: font.bold, fontSize: 18 }}>{formatRupees(e.amount_paise)}</T>
                  {editable ? <ChevronIcon size={18} color={c.muted} /> : null}
                </View>
              );
              // Finalized: the cost opens to show how it was split.
              if (x) return <ExplainedCost key={e.id} row={row} x={x} first={i === 0} testID={`cost-${i}`} />;
              return editable ? (
                <Pressable key={e.id} onPress={() => router.push(`/match/${id}/cost/${e.id}`)} accessibilityRole="button" testID={`cost-${i}`}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{row}</Pressable>
              ) : <View key={e.id}>{row}</View>;
            })}
          </ListCard>
        )}
        {mine && explained.length > 0 && (
          <Card style={{ marginTop: 12, padding: 16 }} testID="my-sum"><T style={{ fontFamily: font.semibold, fontSize: 14 }}>{mine.text}</T></Card>
        )}
        {table && (
          <SplitTableCard table={table}
            collectorFirst={collector && collector.player_id !== myId ? collector.full_name.split(" ")[0] : null} />
        )}
        {explained.length > 0 && (
          <View style={{ marginTop: 12, alignItems: "center" }}>
            <T style={{ color: c.muted, fontSize: 14, textAlign: "center" }}>{`Still looks wrong? Ask ${captainName ?? "your captain"}, or report it below.`}</T>
          </View>
        )}

        <SectionTitle tip={<InfoTip id="shares" label="waived, reduced and paid" />}>{manager ? "Who owes what" : "Who pays what"}</SectionTitle>
        <ListCard label={manager ? "Who owes what" : "Who pays what"}>
          {whoOwes({
            participants, expenses: d.expenses, shares: d.shares, details: d.payDetails, name, me: myId,
            adjustmentDates: new Map(d.adjustments.map((a) => [a.id, a.created_at])),
            appLabel: (app) => PAY_APP_LABEL[app],
            // "Amandeep will pay you back" (4t, W9), as on the website.
            collector: collector ? { id: collector.player_id, name: collector.full_name } : null,
          }).map((r, i) => (
            <View key={r.player_id} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }} testID={`owes-${r.player_id}`}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <Avatar name={r.name} src={photos.get(r.player_id)} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  {/* Tap the name for his Form card (4p); former players stay plain text. */}
                  <View style={{ flexDirection: "row", alignItems: "baseline", minWidth: 0 }}>
                    <View style={{ flexShrink: 1 }}>
                      <PlayerName teamId={team.id} playerId={names.has(r.player_id) ? r.player_id : null} name={r.name}
                        style={{ fontFamily: font.medium, fontSize: 16 }} testID={`name-${r.player_id}`} />
                    </View>
                    {r.you ? <T style={{ color: c.muted, fontSize: 16 }}> (You)</T> : null}
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 3 }}>
                    {r.notes.map((n) => <Chip key={n.text} tone={n.gold ? "gold" : undefined}>{n.text}</Chip>)}
                    {r.status && <Chip tone={PAID_LOOK[r.status].tone}>{PAID_LOOK[r.status].text}</Chip>}
                    {editable && (everyoneCosts.length > 0 || r.waived) && (
                      <Waiver matchId={id} playerId={r.player_id} playerName={r.name} waived={r.waived} effect={waiveEffect(r.player_id)} after={after} />
                    )}
                  </View>
                  {[r.paidText, r.reviewText, ...r.extras, r.upfrontText].filter((t): t is string => !!t).map((t) => (
                    <T key={t} style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>{t}</T>
                  ))}
                  {r.netText ? <T style={{ fontSize: 12, fontFamily: font.semibold, marginTop: 4 }} testID="net-line">{r.netText}</T> : null}
                  {(d.proofsBy.get(r.player_id) ?? []).map((pid, i, all) => (
                    <ProofView key={pid} paymentId={pid} link={all.length > 1 ? `View screenshot ${i + 1}` : "View screenshot"} testID={`match-proof-${r.player_id}`} />
                  ))}
                </View>
                <View style={{ alignItems: "flex-end", maxWidth: 150 }}>
                  {r.amount !== undefined && <T style={{ fontFamily: font.bold, fontSize: 18 }}>{formatRupees(r.amount)}</T>}
                  {r.partText && <T style={{ color: c.muted, fontSize: 12, marginTop: 2, textAlign: "right" }}>{r.partText}</T>}
                </View>
              </View>
            </View>
          ))}
        </ListCard>

        {(archived || d.adjustments.length > 0) && <Adjustments d={d} total={v.total} after={after} />}

        {manager && !draft && !archived && (
          <Card style={{ marginTop: 16, padding: 16, gap: 12 }}>
            <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
              This match is finalized and locked, so the dues players see can't change. Spotted a mistake? Reopen it, fix it, and finalize again.
              It archives by itself 14 days after finalizing; after that, fixes are added as adjustments.
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <ConfirmButton title="Reopen to make changes" confirmLabel="Reopen" testID="reopen-match"
                question="Its dues disappear until you finalize again. Payments already made stay. Late days still count from the first finalize."
                run={async () => { const r = await A.reopenMatch(id); if (r.ok) await after(); return r; }} />
              {captain && d.unpaid.length === 0 && (
                <ConfirmButton title="Archive now" confirmLabel="Archive" question="Everyone has paid. It can't be reopened after this; fixes become adjustments."
                  run={async () => { const r = await A.archiveMatch(id); if (r.ok) await after(); return r; }} />
              )}
            </View>
          </Card>
        )}

        {d.adminAccount && !draft && <MatchPdf matchId={id} unlocked={d.admin} />}

        {d.log.length > 0 && <MatchLog lines={d.log} />}

        <View style={{ alignItems: "center", marginTop: 32 }}>
          <ReportLink match={id} title="Report a problem with this match" size={14} />
        </View>

        {match.short_id ? (
          <T selectable style={{ marginTop: 24, textAlign: "center", color: c.faint, fontSize: 12 }} testID="match-short-id">
            Match ID : <T selectable style={{ color: c.faint, fontSize: 12, fontFamily: font.mono }}>{match.short_id}</T>
          </T>
        ) : null}

        {editable && (
          <Pressable accessibilityRole="button" testID="delete-match" style={{ alignSelf: "center", marginTop: 32, minHeight: 44, justifyContent: "center" }}
            onPress={() => Alert.alert("Delete this draft match", "This can't be undone.", [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: async () => {
                const r = await A.deleteMatch(id);
                if (r.error) return Alert.alert("Couldn't do that", r.error);
                void refreshTeam(team.id, "none");
                router.replace(`/team/${team.id}`);
              } },
            ])}>
            <Text style={{ color: c.owe, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>Delete this draft match</Text>
          </Pressable>
        )}
      </Body>
    </PavilionScreen>
  );
}

/**
 * "Finalize and share dues": asks in a card in the middle of a dimmed, still screen (4r; the website's ConfirmSubmit
 * with `sheet`): "Finalize this match?", Cancel | Finalize, "Finalizing…" until it's done.
 */
function Finalize({ matchId, teamId, hasCosts }: { matchId: string; teamId: string; hasCosts: boolean }) {
  const c = useColors();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setError(null);
    const r = await A.finalizeMatch(matchId);
    if (r.error) {
      setBusy(false);
      return setError(r.error);
    }
    await refreshMatch(matchId, teamId);
    setBusy(false);
    setAsking(false);
    router.setParams({ finalized: "1" });
  }
  return (
    <>
      <Button title={hasCosts ? "Finalize and share dues" : "Add costs to finalize"} testID="finalize" onPress={() => { setError(null); setAsking(true); }} />
      <Modal visible={asking} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!busy) setAsking(false); }}>
        <ModalBackdrop padding={20}>
          <View accessibilityViewIsModal style={{ borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 20 }} testID="finalize-sheet">
            <T accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 18 }}>Finalize this match?</T>
            <T style={{ marginTop: 8, color: c.muted, fontSize: 14, lineHeight: 20 }}>
              Dues go live for everyone, and players get their QR code on WhatsApp. You can reopen it to fix mistakes.
            </T>
            <ErrorText>{error}</ErrorText>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              <View style={{ flex: 1 }}><Button variant="ghost" title="Cancel" disabled={busy} onPress={() => setAsking(false)} testID="finalize-cancel" /></View>
              <View style={{ flex: 1 }}><Button title="Finalize" busyTitle="Finalizing…" busy={busy} onPress={() => void run()} testID="finalize-yes" /></View>
            </View>
          </View>
        </ModalBackdrop>
      </Modal>
    </>
  );
}

/** Waive a player's fee for this match (reason required), or undo it (reason optional) (WaiverControl.tsx). */
function Waiver({ matchId, playerId, playerName, waived, effect, after }: {
  matchId: string; playerId: string; playerName: string; waived: boolean;
  /** What waiving does, e.g. "Waives ₹33 (Ground Fee, Balls). Food, drinks and one-player costs still count." */
  effect: string; after: () => Promise<unknown>;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    const problem = waived ? undoReasonProblem(reason) : waiverReasonProblem(reason);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const r = await A.setWaiver(matchId, playerId, !waived, reason);
    setBusy(false);
    if (r.error) return setError(r.error);
    setOpen(false);
    setReason("");
    await after();
  }
  if (!open) {
    return (
      <Pressable onPress={() => { setReason(""); setError(null); setOpen(true); }} accessibilityRole="button" hitSlop={8}>
        <Text style={{ color: waived ? c.pitch : c.muted, fontFamily: font.semibold, fontSize: 12, textTransform: "capitalize" }}>{waived ? "Undo waiver" : "Waive match fee"}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ width: "100%", marginTop: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      {!waived ? <T style={{ width: "100%", color: c.muted, fontSize: 12 }} testID="waive-effect">{effect}</T> : null}
      <ReasonPicker picks={waived ? UNDO_PICKS : WAIVE_PICKS} optional={waived} value={reason} onChange={setReason}
        label={waived ? `Why remove ${playerName}'s waiver` : `Why waive ${playerName}`} />
      <SmallButton title={waived ? "Remove waiver" : "Waive match fee"} busy={busy} onPress={() => void run()} testID={waived ? "remove-waiver" : "waive-fee"} />
      <Pressable onPress={() => setOpen(false)} hitSlop={8}><Text style={{ color: c.muted, fontSize: 14 }}>Cancel</Text></Pressable>
      {error ? <T style={{ width: "100%", color: c.owe, fontSize: 12 }}>{error}</T> : null}
    </View>
  );
}

/** Extra costs and refunds on an archived match: the list, and the captain's form (slice 5). */
function Adjustments({ d, total, after }: { d: MatchData; total: number; after: () => Promise<unknown> }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const { team, match } = d;
  const canAdd = d.captain && isArchived(match) && !team.closed_at;
  const names = new Map(d.roster.map((r) => [r.player_id, r.full_name]));
  const players = d.participants.map((p) => ({ player_id: p.player_id, name: names.get(p.player_id) ?? "Former player", waived: p.waived }))
    .sort((a, b) => byName(a.name, b.name));
  return (
    <>
      <SectionTitle right={canAdd && !open ? <SmallButton title="Add adjustment" onPress={() => setOpen(true)} testID="add-adjustment" /> : undefined}
        tip={<InfoTip id="adjustment" label="adjustments" />}>Adjustments</SectionTitle>
      {open && (
        <AdjustmentForm matchId={match.id} originalTotal={total} collectorId={team.treasurer_id ?? team.captain_id} players={players} after={after} onClose={() => setOpen(false)}
          people={d.roster.filter((r) => r.member_status === "active").map((r) => ({ player_id: r.player_id, name: r.full_name }))} />
      )}
      {d.adjustments.length === 0 ? (
        <Card style={{ padding: 16 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>
            {d.captain ? "Forgot a cost, or got money back? Add it here with a reason. Players are told on WhatsApp." : "None. Extra costs or refunds the captain adds show here."}
          </T>
        </Card>
      ) : <AdjustmentList items={d.adjustments} myName={onlyMine(d.roster, d.myId)} captain={d.captain} admin={d.admin} after={after} />}
    </>
  );
}

/** The match's status under "vs": the chip itself is centred; an ⓘ sits to its right with a same-width gap on the left. */
function StatusChip({ children, tone, tip }: { children: string; tone?: "gold" | "green"; tip?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
      {tip ? <View style={{ width: 28 }} /> : null}
      <View style={{ flexShrink: 1, alignItems: "center" }}><Chip tone={tone}>{children}</Chip></View>
      {tip}
    </View>
  );
}

/** Match PDF for the admin (the website's "Download match PDF"): made on our server, then the phone's share sheet. */
function MatchPdf({ matchId, unlocked }: { matchId: string; unlocked: boolean }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Card style={{ marginTop: 16, padding: 16 }} testID="match-pdf">
      <T style={{ fontFamily: font.bold }}>Match PDF</T>
      <T style={{ marginTop: 4, color: c.muted, fontSize: 14 }}>
        Costs, each player&apos;s share, what they&apos;ve paid and when, and what&apos;s left. With a reference number and a QR code
        anyone can scan to check it. Only you can download it for now.
      </T>
      <ErrorText>{error}</ErrorText>
      <View style={{ marginTop: 12, alignItems: "flex-start" }}>
        {unlocked ? (
          <SmallButton title={busy ? "Making the PDF…" : "Download match PDF"} busy={busy} onPress={async () => {
            setBusy(true);
            setError(null);
            const r = await A.adminMatchPdf(matchId);
            setBusy(false);
            if (r.error) setError(r.error);
          }} />
        ) : <SmallButton title="Confirm it's you in Admin first" onPress={() => router.push("/admin")} />}
      </View>
    </Card>
  );
}
