import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { longDate, matchTitle, todayIST } from "@shared/format";
import { calendarLink } from "@/lib/native";
import { isArchived, lockLabel, matchSettled } from "@shared/matches";
import { byName, CAT_LABEL, COST_COLOURS, matchView, PAID_LOOK, whoOwes, type PaidStatus } from "@shared/match-view";
import { payBackView } from "@shared/pay-back";
import { explainCosts, mySum, onlyMine, splitTable } from "@shared/split-explain";
import { UNDO_PICKS, WAIVE_PICKS, undoReasonProblem, waiverReasonProblem } from "@shared/waiver-reasons";
import { ProofView } from "@/components/Proof";
import { PAY_APP_LABEL } from "@shared/upi";
import { formatRupees } from "@shared/money/split";
import { matchReminderText, matchShareText, waLink } from "@shared/share";
import { AdjustmentForm, AdjustmentList } from "@/components/Adjustments";
import { Board, GlassTabs, Ground, GroundHead, GroundSheet, ListHeading, PhotoButton, PHOTO_LINE, PhotoTitle, PlainHead } from "@/components/ground";
import { HeaderBell } from "@/components/HeaderBell";
import { ArchiveIcon, CATEGORY_META, ChevronIcon, ClockIcon, PaidIcon, PlusIcon, RefreshIcon, ReviewIcon, WhatsAppIcon } from "@/components/icons";
import { tickSeen,
  Avatar, Body, Button, Card, Chip, ConfirmButton, EmptyState, ErrorText, Loading, Note,
  PavilionScreen, SectionTitle, SlideSubmit, SmallButton, T,
} from "@/components/pavilion";
import { MoreMenu } from "@/components/MoreMenu";
import { PayBackDetails, PayBackRow, PayBackSign } from "@/components/PayBack";
import * as A from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadMatch, type MatchData } from "@/lib/data";
import { success, thunk } from "@/lib/haptics";
import { keys, refreshMatch, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";
import { ReasonPicker } from "@/components/ReasonPicker";
import { ExplainedCost } from "@/components/SplitExplain";
import { PlayerName } from "@/components/PlayerCard";
import { MatchLog } from "@/components/MatchLog";
import { Press } from "@/components/Press";

/** One match (website src/app/matches/[id]/page.tsx, Under Lights): the stumps photo with the fixture, then its tabs. */
export default function MatchScreen() {
  const { id, finalized } = useLocalSearchParams<{ id: string; finalized?: string }>();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  useScreenTiming("/app/match/[id]", !!q.data);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar="none">
        <PlainHead back backTo="/teams" title="Match" />
        <Body><EmptyState title="Match not found">It may have been deleted, or you're not in this team.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={5} />;
  return <Match d={q.data} justFinalized={!!finalized} refetch={() => q.refetch()} />;
}

type Tab = "owes" | "scorecard" | "adjust" | "costs" | "shares" | "log" | "share" | "squad";

function Match({ d, justFinalized, refetch }: { d: MatchData; justFinalized: boolean; refetch: () => Promise<unknown> }) {
  const c = useColors();
  const { match, team, manager, captain, participants, myId } = d;
  const id = match.id;
  const draft = match.status === "draft";
  const archived = isArchived(match);
  // Archived only once everyone has paid; locked but collecting says so.
  const lock = lockLabel(match, d.progress);
  const editable = manager && draft;
  const names = new Map(d.roster.map((r) => [r.player_id, r.full_name]));
  const name = (pid: string) => names.get(pid) ?? "Former player";
  const photos = new Map(d.roster.map((r) => [r.player_id, r.avatar_url]));
  const v = matchView({ expenses: d.expenses, shares: d.shares, participants, me: myId });
  const myLines = v.myLines.map((l) => ({ ...l, label: l.description || CATEGORY_META[l.category].label }));
  const collector = d.roster.find((r) => r.player_id === (team.treasurer_id ?? team.captain_id));
  const after = () => refreshMatch(id, team.id);
  const p = d.progress;
  const questioned = d.adjustments.some((a) => a.status === "questioned" && (captain || d.admin));
  const [done, setDone] = useState<string | null>(null);
  // Reopen or Archive at work: the other one waits.
  const [acting, setActing] = useState(false);

  // "How the split works" for everyone who played, once the match is finalized.
  const explained = draft ? [] : explainCosts({ costs: v.costs, shares: d.shares, participants, name, me: myId });
  const mine = draft ? null : mySum({ costs: v.costs, shares: d.shares, me: myId, collects: collector?.player_id === myId });
  const table = draft || !explained.length ? null : splitTable({ costs: v.costs, shares: d.shares, participants, name, me: myId });
  const captainName = d.roster.find((r) => r.player_id === team.captain_id)?.full_name;
  // "Waive match fee" covers only Everyone costs: say how much, and which.
  const everyoneCosts = v.costs.filter((e) => e.split_type === "all");
  const waiveEffect = (pid: string) => {
    const mineShares = d.shares.filter((x) => x.player_id === pid && x.adjustment === "none" && everyoneCosts.some((e) => e.id === x.expense_id));
    const what = [...new Set(everyoneCosts.map((e) => CAT_LABEL[e.category]))].join(", ");
    const amount = mineShares.reduce((t, x) => t + x.amount_paise, 0);
    const rest = v.costs.some((e) => e.split_type !== "all") ? " Food, drinks and one-player costs still count." : "";
    return `Waives ${formatRupees(amount)} (${what}).${rest}`;
  };
  // Players waived on a cost but paying for others: say which ("Balls waived") in the WhatsApp text.
  const costWaived = new Set(d.shares.filter((x) => x.adjustment === "waived" && v.costs.some((e) => e.id === x.expense_id)).map((x) => x.player_id));
  const byCostWaived = (pid: string) => v.costs.filter((e) => d.shares.some((x) => x.expense_id === e.id && x.player_id === pid && x.adjustment === "waived"))
    .map((e) => CAT_LABEL[e.category]).join(" & ");
  const shareText = matchShareText(CONFIG.site, {
    teamName: team.name, match, totalPaise: v.total, teamId: team.id, treasurerName: collector?.full_name,
    lines: participants.map((x) => {
      const amount = v.perPlayer.get(x.player_id) ?? 0;
      return {
        name: name(x.player_id), amountPaise: amount,
        note: x.waived ? (x.waive_reason ? `waived, ${x.waive_reason}` : "waived") : amount === 0 ? "waived"
          : [v.reduced.has(x.player_id) && "reduced", costWaived.has(x.player_id) && `${byCostWaived(x.player_id)} waived`].filter(Boolean).join(", ") || undefined,
      };
    }),
  });
  const reminder = d.unpaid.length
    ? matchReminderText(CONFIG.site, { teamName: team.name, match, collectorName: collector?.full_name, teamId: team.id, unpaid: d.unpaid })
    : null;

  /** For a player who paid upfront: the sign beside his amount and what a tap on it opens (APP-ROUND 41). */
  const payBack = (pid: string | null) => {
    const b = pid ? d.payBacks.get(pid) : undefined;
    return b ? { upfront: b.upfront_paise, ...payBackView(b, {
      you: pid === myId, collector: collector?.full_name,
      costs: [...new Set(v.costs.filter((e) => e.paid_by === pid && e.amount_paise > 0).map((e) => e.description || CAT_LABEL[e.category]))],
    }) } : null;
  };
  const firstCaptain = captainName?.split(" ")[0] ?? "your captain";
  const collectorFirst = collector?.full_name.split(" ")[0] ?? "Your captain";
  const share = v.myShare ?? 0;
  // Extra costs or refunds added later are part of his share, but not of the cost lines above it.
  const added = share - myLines.reduce((t, l) => t + l.mine, 0);
  const inReview = d.payDetails.filter((x) => x.status === "review").length;
  const played = myLines.length > 0 || added !== 0;

  // The match's state, with an ⓘ that explains all four.
  const stateTip = (current: string) => <InfoTip id="matchStates" label="each match state" current={current} />;
  const stateChip = draft ? <StateChip tone="gold" tip={stateTip("Draft")}>Draft, not shared yet</StateChip>
    : lock === "archived" ? <StateChip tip={stateTip("Archived")}>Archived</StateChip>
    : lock === "locked" ? <StateChip tone="gold" tip={stateTip("Match Locked")}>Match Locked | Collecting</StateChip>
    : <StateChip tone="green" tip={stateTip("Finalized")}>Finalized</StateChip>;

  const deleteDraft = () => Alert.alert("Delete this draft match", "This can't be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: async () => {
      const r = await A.deleteMatch(id);
      if (r.error) return Alert.alert("Couldn't do that", r.error);
      void refreshTeam(team.id, "none");
      router.replace(`/team/${team.id}`);
    } },
  ]);
  const menu = (
    <MoreMenu title={matchTitle(match)} items={[
      ...(editable ? [{ label: "Edit Match Details", onPress: () => router.push(`/match/${id}/edit`), testID: "edit-match" }] : []),
      ...(table ? [{ label: "Understand the Split Better", onPress: () => router.push(`/match/${id}/split`), testID: "split-better" }] : []),
      // A match still to come: into the phone's calendar (0.6.0).
      ...(match.match_date >= todayIST() ? [{ label: "Add to Calendar", testID: "add-calendar", onPress: () => void Linking.openURL(calendarLink({
        title: `${team.name} vs ${match.opponent || "Match"}`, date: match.match_date, place: match.venue, details: `${CONFIG.site}/matches/${id}` })) }] : []),
      { label: "Report a Problem", onPress: () => router.push(`/report?match=${id}` as never), testID: "report-match" },
      ...(editable ? [{ label: "Delete This Draft Match", onPress: deleteDraft, testID: "delete-match" }] : []),
    ]} />
  );

  // ---- What the tabs hold ----

  // His own sum. If he paid upfront: a sign, and the details on a tap.
  const myBack = payBack(myId);
  const sumCard = mine && (myBack ? (
    <Card style={{ marginTop: 12, paddingHorizontal: 18, paddingVertical: 14 }} testID="my-sum">
      <PayBackRow>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <T style={{ flex: 1, minWidth: 0, fontSize: 15, fontFamily: font.semibold }}>You paid {formatRupees(myBack.upfront)} upfront</T>
          <PayBackSign label={myBack.label} done={myBack.done} who="you" />
          <PayBackDetails lines={myBack.lines} note={myBack.note} />
        </View>
      </PayBackRow>
    </Card>
  ) : <Card style={{ marginTop: 12, paddingHorizontal: 18, paddingVertical: 14 }} testID="my-sum"><T style={{ fontSize: 15, fontFamily: font.semibold }}>{mine.text}</T></Card>);

  const scorecard = (
    <>
      {v.costs.length === 0 ? (
        <EmptyState title="No costs added yet">{manager ? "Start with the ground fee." : "The treasurer hasn't added costs yet."}</EmptyState>
      ) : (
        <Card style={{ paddingHorizontal: 18 }} testID={explained.length ? "split-explained" : "match-costs"}>
          {v.costs.map((e, i) => {
            const meta = CATEGORY_META[e.category];
            const x = explained.find((k) => k.id === e.id);
            const row = (
              <View style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 }}>
                {draft ? <meta.icon size={22} color={c.muted} /> : null}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={{ fontFamily: font.semibold }}>{e.description || meta.label}</T>
                  <T style={{ color: c.muted, fontSize: 14 }}>Paid by {e.paid_by === myId ? "you" : name(e.paid_by)}</T>
                  {/* Finalized: opening the cost says who shared it, so not twice. */}
                  {!x ? <T style={{ color: c.muted, fontSize: 14 }}>{v.splitLabel(e, name)}</T> : null}
                </View>
                <T style={{ fontSize: 19, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(e.amount_paise)}</T>
                {editable ? <ChevronIcon size={16} color={c.muted} /> : null}
              </View>
            );
            if (x) return <ExplainedCost key={e.id} row={row} x={x} first={i === 0} testID={`cost-${i}`} />;
            return (
              <View key={e.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                {editable ? (
                  <Pressable onPress={() => router.push(`/match/${id}/cost/${e.id}`)} accessibilityRole="button" testID={`cost-${i}`}
                    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{row}</Pressable>
                ) : row}
              </View>
            );
          })}
          <TotalLine label="Match total" paise={v.total} />
          {v.byCategory.length > 1 && (
            // Where the money went, largest first.
            <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 14, paddingBottom: 16 }}>
              <View style={{ flexDirection: "row", height: 5, gap: 4 }} accessibilityElementsHidden>
                {v.byCategory.map(([k, amt], i) => <View key={k} style={{ flex: amt, borderRadius: 3, backgroundColor: COST_COLOURS[i % COST_COLOURS.length] }} />)}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 10 }}>
                {v.byCategory.map(([k, amt], i) => (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COST_COLOURS[i % COST_COLOURS.length] }} />
                    <T style={{ color: c.muted, fontSize: 14 }}>{CATEGORY_META[k].label} {Math.round((100 * amt) / v.total)}%</T>
                  </View>
                ))}
              </View>
            </View>
          )}
        </Card>
      )}
      {explained.length > 0 && <Quiet>Tap a cost to see how it was split.</Quiet>}
      {explained.length > 0 && (manager || myLines.length === 0) && sumCard}
      {table && (
        // The whole match as a table, on its own screen.
        <Press onPress={() => router.push(`/match/${id}/split`)} accessibilityRole="link" style={{ alignSelf: "center", minHeight: 44, justifyContent: "center" }} testID="split-better-link">
          <T style={{ color: c.muted, fontSize: 15, fontFamily: font.semibold, textDecorationLine: "underline" }}>Understand the Split Better</T>
        </Press>
      )}
      {d.adminAccount && !draft && <MatchPdf matchId={id} unlocked={d.admin} />}
      {/* Everyone else: "Coming Soon" once everyone has paid (owner, 2 Jan 2027). The PDF itself is still only the admin's. */}
      {!d.adminAccount && !draft && matchSettled(d.progress) && (
        <Card style={{ marginTop: 16, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }} testID="pdf-soon">
          <T style={{ flexShrink: 1, fontFamily: font.semibold }}>Match PDF</T>
          <SmallButton title="Coming Soon" disabled resting onPress={() => {}} />
        </Card>
      )}
    </>
  );

  const people = (
    <Card style={{ paddingHorizontal: 18 }} testID="who-owes">
      {whoOwes({
        participants, expenses: d.expenses, shares: d.shares, details: d.payDetails, name, me: myId,
        adjustmentDates: new Map(d.adjustments.map((a) => [a.id, a.created_at])),
        appLabel: (app) => PAY_APP_LABEL[app],
        collector: collector ? { id: collector.player_id, name: collector.full_name } : null,
      }).map((r, i) => {
        const back = payBack(r.player_id);
        const lines = [r.paidText, r.reviewText, ...r.extras, back ? `Paid ${formatRupees(back.upfront)} upfront` : r.upfrontText].filter((t): t is string => !!t);
        const shots = d.proofsBy.get(r.player_id) ?? [];
        const canWaive = editable && (everyoneCosts.length > 0 || r.waived);
        // Only a name and one line under it ("Paid 2 Jan"): the two together stand centred beside the picture (owner, 2 Jan 2027).
        const simple = lines.length === 1 && r.notes.length === 0 && (!r.netText || !!back) && shots.length === 0 && !canWaive;
        return (
          <View key={r.player_id} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }} testID={`owes-${r.player_id}`}>
            <PayBackRow>
              <View style={{ flexDirection: "row", alignItems: simple ? "center" : "flex-start", gap: 12 }}>
                <Avatar name={r.name} src={photos.get(r.player_id)} size={44} top />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" }}>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline" }}>
                        <PlayerName teamId={team.id} playerId={names.has(r.player_id) ? r.player_id : null} name={r.name}
                          style={{ fontFamily: font.semibold }} testID={`name-${r.player_id}`} />
                        {r.you ? <T style={{ color: c.muted }}> (You)</T> : null}
                      </View>
                      {r.notes.map((n) => <T key={n.text} style={{ fontSize: 14, color: n.gold ? c.goldInk : c.muted }}>{n.text}</T>)}
                      {simple ? <T style={{ color: c.muted, fontSize: 14 }}>{lines[0]}</T> : null}
                    </View>
                    <View style={{ alignItems: "flex-end", maxWidth: 150 }}>
                      {r.amount !== undefined && <T style={{ fontSize: 19, fontFamily: font.medium, fontVariant: ["tabular-nums"], lineHeight: 24 }}>{formatRupees(r.amount)}</T>}
                      {back ? <PayBackSign label={back.label} done={back.done} who={r.name} /> : r.status ? <PaidSignal status={r.status} /> : null}
                      {r.partText ? <T style={{ color: c.muted, fontSize: 14, marginTop: 2, textAlign: "right" }}>{r.partText}</T> : null}
                    </View>
                  </View>
                  {(simple ? [] : lines).map((t) => (
                    <T key={t} style={{ color: c.muted, fontSize: 14 }}>{t}</T>
                  ))}
                  {r.netText && !back ? <T style={{ fontSize: 14, fontFamily: font.semibold }} testID="net-line">{r.netText}</T> : null}
                  {shots.map((pid, k, all) => (
                    <ProofView key={pid} paymentId={pid} link={all.length > 1 ? `View screenshot ${k + 1}` : "View screenshot"} testID={`match-proof-${r.player_id}`} />
                  ))}
                  {canWaive && (
                    <Waiver matchId={id} playerId={r.player_id} playerName={r.name} waived={r.waived} effect={waiveEffect(r.player_id)} after={after} />
                  )}
                </View>
              </View>
              {back ? <PayBackDetails lines={back.lines} note={back.note} /> : null}
            </PayBackRow>
          </View>
        );
      })}
    </Card>
  );
  const waivers = v.waiverSummary === "Nobody waived" ? null : v.waiverSummary;
  // Above the list of players, for everyone: "11 Players" and "1 waived (i)".
  const waivedHeading = (
    <ListHeading style={{ marginBottom: 10 }} testID="waived-line"
      side={<><T style={{ color: c.muted, fontSize: 14 }}>{waivers ?? "Waived, reduced and paid"}</T><InfoTip id="shares" label="waived, reduced and paid" /></>}>
      {`${participants.length} ${participants.length === 1 ? "Player" : "Players"}`}
    </ListHeading>
  );
  const adjusted = (archived || d.adjustments.length > 0) && <Adjustments d={d} total={v.total} after={after} />;

  const canArchive = captain && d.unpaid.length === 0;
  const adjustTab = (
    <>
      {adjusted}
      {!archived && (
        <>
          {d.adjustments.length === 0 && <Quiet>Forgot a cost, or got money back? Once the match is archived, add it here with a reason. Players are told on WhatsApp.</Quiet>}
          {/* Side by side when there are two (owner, 30 Dec 2026): the quiet one to change it, the dark one to close it for good. */}
          <View style={{ marginTop: 16, flexDirection: "row", gap: 10 }} testID="match-choices">
            <View style={{ flex: 1 }}>
              <ConfirmButton big tight={canArchive} title={canArchive ? "Reopen" : "Reopen to Make Changes"} busyTitle="Reopening…" confirmLabel="Reopen" testID="reopen-match"
                icon={<RefreshIcon size={19} color={c.ink} />} disabled={acting} onBusy={setActing}
                question="Its dues disappear until you finalize again. Payments already made stay. Late days still count from the first finalize."
                run={async () => { const r = await A.reopenMatch(id); if (r.ok) await after(); return r; }} />
            </View>
            {canArchive && (
              <View style={{ flex: 1 }}>
                <ConfirmButton big tight primary title="Archive Now" busyTitle="Archiving…" confirmLabel="Archive" testID="archive-match"
                  icon={<ArchiveIcon size={19} color={c.ctaInk} />} disabled={acting} onBusy={setActing}
                  question="Everyone has paid. It can't be reopened after this; fixes become adjustments."
                  run={async () => { const r = await A.archiveMatch(id); if (r.ok) { success(); await after(); } return r; }} />
              </View>
            )}
          </View>
          <Quiet>
            This match is finalized and locked, so the dues players see can't change. Spotted a mistake? Reopen it, fix it, and finalize again.
            It archives by itself 14 days after finalizing.
          </Quiet>
        </>
      )}
      {d.log.length > 0 && <View style={{ marginTop: 16 }}><MatchLog lines={d.log} /></View>}
    </>
  );

  // His own costs, line by line; the lines and the total always add up.
  const shareTab = (
    <>
      <Card style={{ paddingHorizontal: 18 }} testID="my-share">
        {myLines.map((l, i) => (
          <View key={l.id} style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontFamily: font.semibold }}>{l.label}</T>
              <T style={{ color: c.muted, fontSize: 14 }}>{l.how === "just you" ? "Just you" : `${formatRupees(l.amount)} ${l.how.replace(/^S/, "s")}`}</T>
            </View>
            <T style={{ fontSize: 19, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(l.mine)}</T>
          </View>
        ))}
        {added !== 0 && (
          <View style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: myLines.length ? 1 : 0, borderTopColor: c.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontFamily: font.semibold }}>Added After the Match</T>
              <T style={{ color: c.muted, fontSize: 14 }}>Extra costs and refunds, listed below</T>
            </View>
            <T style={{ fontSize: 19, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{added < 0 ? "−" : ""}{formatRupees(Math.abs(added))}</T>
          </View>
        )}
        <TotalLine label="Your share" paise={share} />
      </Card>
      {mine && mine.upfront > 0 && !draft && sumCard}
      <Quiet>{draft ? "Costs can still change. You owe nothing until your captain finalizes the match." : `Looks wrong? Ask ${firstCaptain}, or report it from the menu at the top.`}</Quiet>
      {adjusted}
    </>
  );

  const squadTab = (
    <>
      {!draft && p && p.players_due > 0 && (
        <View style={{ marginHorizontal: 6, marginBottom: 16 }} testID="squad-paid">
          <Text style={{ color: c.ink, fontFamily: font.medium, fontSize: 17 }}>
            <Text style={{ fontFamily: font.light, fontSize: 32, letterSpacing: -1.3 }}>
              {p.players_due > 1 && p.players_paid === p.players_due ? `All ${p.players_due}` : `${p.players_paid} of ${p.players_due}`}
            </Text>
            {p.players_due === 1 ? " player has paid" : " players have paid"}
          </Text>
          <T style={{ marginTop: 6, color: c.muted, fontSize: 15 }}>{collectorFirst} collects the money for this match</T>
        </View>
      )}
      {waivedHeading}
      {people}
    </>
  );

  // ---- The page ----

  const head = (space: [number, number]) => (
    <GroundHead back backTo={`/team/${team.id}`} bell={<HeaderBell />} actions={menu} space={[space[0], space[1] + 10 + (match.venue ? 23 : 0)]}>
      <T style={[PHOTO_LINE, { color: c.ink, opacity: 0.85, paddingTop: 14 }]}>{team.name}</T>
      <PhotoTitle style={{ fontSize: 44, lineHeight: 47 }}>{matchTitle(match)}</PhotoTitle>
      <View style={{ paddingBottom: 10 }}>
        <T style={[PHOTO_LINE, { color: c.ink, opacity: 0.85, marginTop: 4 }]}>{longDate(match.match_date)}</T>
        {match.venue ? <T style={[PHOTO_LINE, { color: c.ink, opacity: 0.85 }]}>{match.venue}</T> : null}
        {!(manager && draft) && <View style={{ marginTop: 8, flexDirection: "row" }} testID="match-status">{stateChip}</View>}
      </View>
    </GroundHead>
  );
  const notices = (
    <>
      {((justFinalized && !draft) || done) && <View style={{ marginBottom: 12 }}><Note tone="green" role="status">{done ?? "Match finalized. Dues are live; share them with the team."}</Note></View>}
    </>
  );
  const matchIdLine = match.short_id ? (
    <T selectable style={{ marginTop: 24, textAlign: "center", color: c.muted, fontSize: 15 }} testID="match-short-id">
      Match ID : <T selectable style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{match.short_id}</T>
    </T>
  ) : null;

  if (manager && !draft) {
    // The captain or treasurer, once the dues are shared.
    const shareDues = () => Linking.openURL(waLink(shareText));
    return (
      <Tabbed key="shared" screen={{ footer: null, refetch }} initial={questioned ? "adjust" : "owes"} photo={{ room: 100 }}
        top={<>
          {head([62, 190])}
          <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
            <Board facts={[
              { label: "To Collect", value: formatRupees(Math.max(0, (p?.due_paise ?? 0) - (p?.paid_paise ?? 0))) },
              { label: "Paid", value: p && p.players_due > 0 ? `${p.players_paid} of ${p.players_due}` : "–" },
              { label: "In Review", value: inReview > 0 ? String(inReview) : "None", onPress: () => router.push(`/team/${team.id}/payments`) },
            ]} />
            <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }} testID="match-actions">
              {reminder ? (
                <>
                  <PhotoButton title={`Remind ${d.unpaid.length}`} accessibilityLabel={`Remind ${d.unpaid.length} unpaid on WhatsApp`} icon={<WhatsAppIcon size={20} color={c.ctaInk} />}
                    onPress={() => Linking.openURL(waLink(reminder))} testID="remind-unpaid" />
                  <PhotoButton title="Share dues" glass accessibilityLabel="Share dues on WhatsApp" onPress={shareDues} testID="share-all" />
                </>
              ) : (
                <PhotoButton title="Share dues" accessibilityLabel="Share dues on WhatsApp" icon={<WhatsAppIcon size={20} color={c.ctaInk} />} onPress={shareDues} testID="share-dues" />
              )}
            </View>
          </View>
        </>}
        before={notices} after={matchIdLine}
        items={[
          { id: "owes", label: "Who Owes", content: <>{waivedHeading}{people}</> },
          { id: "scorecard", label: "Cost Split", content: scorecard },
          { id: "adjust", label: "Adjust", content: adjustTab },
        ]} />
    );
  }

  if (editable) {
    // The captain or treasurer, while the costs go in.
    return (
      <Tabbed key="draft" screen={{ footer: null, refetch }} initial="costs" photo={{ room: 96 }} onPhoto
        top={<>
          {head([62, 168])}
          <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
            <Board facts={[
              { label: "Match Cost", value: formatRupees(v.total) },
              { label: "Played", value: String(participants.length) },
              { label: "Status", value: <View style={{ flexDirection: "row", alignItems: "center" }}><T style={{ fontFamily: font.semibold }}>Draft</T><InfoTip id="matchStates" label="each match state" current="Draft" /></View> },
            ]} />
          </View>
        </>}
        before={notices}
        items={[
          { id: "costs", label: "Costs", content: (
            <>
              {scorecard}
              <View style={{ marginTop: 14 }}>
                <Button variant="ghost" title="Add cost" icon={<PlusIcon size={20} color={c.ink} />} onPress={() => router.push(`/match/${id}/cost/new`)} testID="add-cost" />
              </View>
            </>
          ) },
          { id: "shares", label: "Shares", content: (
            <>
              {waivers ? <T style={{ marginHorizontal: 6, marginBottom: 12, color: c.muted }}>{waivers}</T> : null}
              {people}
              <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 12 }}>
                <T style={{ color: c.muted, fontSize: 15, textAlign: "center", flexShrink: 1 }}>Waive lets a player off the ground, balls and umpire for this match.</T>
                <InfoTip id="shares" label="waived, reduced and paid" />
              </View>
            </>
          ) },
          { id: "log", label: "Log", content: (
            <>
              {d.log.length > 0 ? <MatchLog lines={d.log} /> : <EmptyState title="Nothing here yet" />}
              <Quiet>Only the captain, treasurer and admin see this.</Quiet>
            </>
          ) },
        ]}
        after={<>
          <View style={{ marginTop: 20 }}>
            <Finalize matchId={id} teamId={team.id} hasCosts={d.expenses.length > 0} onDone={() => setDone("Dues Shared. Players get their QR code on WhatsApp.")} />
          </View>
          <Quiet testID="share-note">{d.expenses.length > 0
            ? "Everyone sees their share, and players get their QR code on WhatsApp. You can reopen it later to fix a mistake."
            : "Players owe nothing until you do this. Add every cost first."}</Quiet>
          {matchIdLine}
        </>} />
    );
  }

  // A player (or the admin looking in).
  const pay = d.myLeft !== null && d.myLeft > 0 && !draft;
  const footer = !pay || d.myLeft === null ? null : d.myInReview ? (
    // Sent and waiting: amber edge, a filled clock and what it's waiting for.
    <View accessibilityRole="text" accessibilityState={{ disabled: true }} testID="match-in-review"
      style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, borderWidth: 1.5, borderColor: c.bail,
        backgroundColor: c.goldSoft, paddingLeft: 10, paddingRight: 24, paddingVertical: 8 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.bail, alignItems: "center", justifyContent: "center" }}>
        <ClockIcon size={21} color="#ffffff" strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 16 }} testID="match-in-review-label">In Review</T>
        <T style={{ color: c.goldInk, opacity: 0.8, fontFamily: font.medium, fontSize: 13 }}>Waiting for {collector?.full_name.split(" ")[0] ?? "your captain"} to approve</T>
      </View>
      <T style={{ color: c.goldInk, fontSize: 21, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(d.myLeft)}</T>
    </View>
  ) : (
    <View testID="pay-bar" style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, paddingVertical: 7, paddingLeft: 24, paddingRight: 7,
      backgroundColor: c.glassStrong, borderWidth: 1, borderColor: c.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)" }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ color: c.muted, fontSize: 13 }}>You Owe</T>
        <T style={{ fontSize: 21, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(d.myLeft)}</T>
      </View>
      <Pressable onPress={() => router.push(`/team/${team.id}/pay`)} accessibilityRole="button" accessibilityLabel={`Pay ${formatRupees(d.myLeft)}`} testID="match-pay"
        style={({ pressed }) => ({ minHeight: 50, paddingHorizontal: 28, borderRadius: 999, backgroundColor: c.cta, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
        <Text style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 17 }}>Pay</Text>
      </Pressable>
    </View>
  );
  return (
    <Tabbed key="player" screen={{ footer, refetch }} initial={played ? "share" : "scorecard"} photo={{ room: 105 }} onPhoto
      top={head([48, 40])}
      before={notices} after={matchIdLine}
      items={[
        ...(played ? [{ id: "share" as const, label: "My Share", content: shareTab }] : []),
        { id: "scorecard", label: "Cost Split", content: <>{scorecard}{!played && adjusted}</> },
        { id: "squad", label: "Squad", content: squadTab },
      ]} />
  );
}

/**
 * The screen around the tabs: the stumps photo with `top` on it, then the tabs and what the picked one holds. `onPhoto`: the tabs sit
 * on the photo, above the sheet (draft and players, as on the website).
 */
function Tabbed({ top, items, initial, before, after, onPhoto, photo, screen }: {
  top: React.ReactNode; items: { id: Tab; label: string; content: React.ReactNode }[]; initial: Tab;
  before?: React.ReactNode; after?: React.ReactNode; onPhoto?: boolean; photo: { room: number };
  screen: { footer: React.ReactNode; refetch: () => Promise<unknown> };
}) {
  const [tab, setTab] = useState<Tab>(items.some((i) => i.id === initial) ? initial : items[0].id);
  const tabs = <GlassTabs items={items.map((i) => ({ id: i.id, label: i.label, testID: `tab-${i.id}` }))} value={tab} onChange={setTab} />;
  return (
    <PavilionScreen flush testID="match-screen" onRefresh={screen.refetch} tabBar="none" footer={screen.footer} skyHeight={0}>
      <Ground photo="stumps" height={110.26} room={photo.room} top={<>
        {top}
        {onPhoto ? <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>{tabs}</View> : null}
      </>}>
        <GroundSheet>
          {before}
          {onPhoto ? null : <View style={{ marginBottom: 16 }}>{tabs}</View>}
          {items.find((i) => i.id === tab)?.content}
          {after}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** A quiet centered line under a card. */
function Quiet({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const c = useColors();
  return <T testID={testID} style={{ marginTop: 12, alignSelf: "center", maxWidth: 336, textAlign: "center", color: c.muted, fontSize: 15 }}>{children}</T>;
}

/** The last line of a scorecard: what it adds up to. */
function TotalLine({ label, paise }: { label: string; paise: number }) {
  const c = useColors();
  return (
    <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 12 }}>
      <T style={{ fontFamily: font.semibold }}>{label}</T>
      <T style={{ fontSize: 25, letterSpacing: -0.5, fontVariant: ["tabular-nums"] }}>{formatRupees(paise)}</T>
    </View>
  );
}

/** Whether he has paid his share of this match, as a sign: a tick = Paid, a clock = In Review. */
function PaidSignal({ status }: { status: PaidStatus }) {
  const c = useColors();
  const color = status === "paid" ? c.pitch : status === "review" ? c.goldInk : c.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
      {status === "paid" ? <PaidIcon size={18} color={color} /> : status === "review" ? <ReviewIcon size={18} color={color} /> : null}
      <T style={{ color, fontSize: 14 }}>{PAID_LOOK[status].text}</T>
    </View>
  );
}

/** The match's state as a chip, with its ⓘ. */
function StateChip({ children, tone, tip }: { children: string; tone?: "gold" | "green"; tip: React.ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center" }}><Chip tone={tone}>{children}</Chip>{tip}</View>;
}

/** "Slide to Share Dues" (website: the slide is the confirmation): Sharing Dues…, then the green line on the screen. */
function Finalize({ matchId, teamId, hasCosts, onDone }: { matchId: string; teamId: string; hasCosts: boolean; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  /** Whether they're shared: the slide stays green until the match shows itself as shared. */
  async function run(): Promise<boolean> {
    thunk();
    setError(null);
    const r = await A.finalizeMatch(matchId);
    if (r.error) {
      setError(r.error);
      return false;
    }
    success();
    void tickSeen().then(() => refreshMatch(matchId, teamId)).catch(() => {}).then(onDone);
    return true;
  }
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <SlideSubmit title={hasCosts ? "Slide to Share Dues" : "Add costs to finalize"} busyTitle="Sharing Dues…" savedTitle="Dues Shared" disabled={!hasCosts}
        onSubmit={run} testID="finalize" />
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
      <Press onPress={() => { setReason(""); setError(null); setOpen(true); }} accessibilityRole="button" hitSlop={8}>
        <Text style={{ color: waived ? c.pitch : c.muted, fontFamily: font.semibold, fontSize: 12, textTransform: "capitalize" }}>{waived ? "Undo waiver" : "Waive match fee"}</Text>
      </Press>
    );
  }
  return (
    <View style={{ width: "100%", marginTop: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      {!waived ? <T style={{ width: "100%", color: c.muted, fontSize: 12 }} testID="waive-effect">{effect}</T> : null}
      <ReasonPicker picks={waived ? UNDO_PICKS : WAIVE_PICKS} optional={waived} value={reason} onChange={setReason}
        label={waived ? `Why remove ${playerName}'s waiver` : `Why waive ${playerName}`} />
      <SmallButton title={waived ? "Remove waiver" : "Waive match fee"} busy={busy} onPress={() => void run()} testID={waived ? "remove-waiver" : "waive-fee"} />
      <Press onPress={() => setOpen(false)} hitSlop={8}><Text style={{ color: c.muted, fontSize: 14 }}>Cancel</Text></Press>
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
