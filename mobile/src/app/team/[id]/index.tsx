import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { matchTitle, todayIST } from "@shared/format";
import { lockLabel, matchStage, type MatchLite, type MatchProgress, type Stage } from "@shared/matches";
import { formatRupees } from "@shared/money/split";
import { reminderText, upiReminderText, waLink } from "@shared/share";
import { payBackReady } from "@shared/payback";
import { playerTypesLabel } from "@shared/profile";
import { ticketShare, type MyPart } from "@shared/ticket-share";
import { collectingMatches, matchDueRows } from "@shared/dues-by-match";
import { DuesMatchChips, MatchDuesList } from "@/components/DuesByMatch";
import { collectSummary, duesRowLabel, myTeamPosition, ROLE_LABEL, type DuesRow } from "@shared/teams";
import { Board, dateParts, GlassTabs, Ground, GroundHead, GroundSheet, ListHeading, PhotoButton, PHOTO_LINE, PhotoTitle, Ticket, TicketStub, type BoardFact, PlainHead } from "@/components/ground";
import { AvailabilityCards } from "@/components/Availability";
import { ArrowIcon, ClockIcon, PaidIcon, WhatsAppIcon } from "@/components/icons";
import { HeaderBell } from "@/components/HeaderBell";
import { InfoTip } from "@/components/InfoTip";
import { MatchStack } from "@/components/MatchStack";
import { QuickSheet, type QuickAction } from "@/components/QuickSheet";
import { calendarLink } from "@/lib/native";
import { MoreMenu } from "@/components/MoreMenu";
import { Notice } from "@/components/NoTeams";
import { VerifiedBadge } from "@/components/PlayerMenu";
import { PlayerName } from "@/components/PlayerCard";
import { SetupChecklist } from "@/components/SetupChecklist";
import { SwipeRow } from "@/components/SwipeRow";
import {
  Amount, Avatar, Body, Button, Card, EmptyState, GradeBadge, Loading, Note, PavilionScreen, Row, SmallButton, T, TeamBadge,
} from "@/components/pavilion";
import { CONFIG } from "@/lib/config";
import { loadTeam, type RosterRow } from "@/lib/data";
import { keys } from "@/lib/query";
import { useScreenTiming } from "@/lib/speed";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "@/components/Press";

type Tab = "matches" | "dues" | "squad";

/**
 * One team (website src/app/teams/[id]/page.tsx, Under Lights): the aerial photo with the logo, the name and who runs it, the
 * scoreboard strip and one button (Remind for the captain, Pay for a player); then Matches (open tickets, then the piles of settled
 * and archived ones), Dues and Squad, with the less-used links in the "…" menu.
 */
export default function TeamScreen() {
  const { id, tab: startTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.team(id), queryFn: () => loadTeam(id) });
  useScreenTiming("/app/team/[id]", !!q.data);
  const [tab, setTab] = useState<Tab>(startTab === "dues" ? "dues" : startTab === "squad" ? "squad" : "matches");
  const [duesFor, setDuesFor] = useState<string | null>(null);
  const d = q.data;
  const manager = !!d?.manager;
  const sum = d ? collectSummary(d.dues, d.collector) : null;
  const me = d ? myTeamPosition(d.myRow, d.myId === d.collector) : null;

  if (d === null) {
    return (
      <PavilionScreen tabBar={false}>
        <PlainHead back backTo="/teams" title="Team" />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!d || !sum || !me) return <Loading error={q.error} onRetry={() => q.refetch()} back />;
  const { team, role } = d;
  const byId = new Map(d.roster.map((r) => [r.player_id, r]));
  const active = d.roster.filter((r) => r.member_status === "active");
  const unverified = active.filter((r) => !r.verified).length;
  const fullName = (pid: string | null | undefined) => byId.get(pid ?? "")?.full_name;
  // Who runs the team, one under the other; yours says "You're ..." (owner, 26 Dec 2026).
  const captainLine = `Captain : ${fullName(team.captain_id) ?? ""}`;
  const treasurerLine = fullName(team.treasurer_id) ? [`Treasurer : ${fullName(team.treasurer_id)}`] : [];
  const lines = team.closed_at ? ["Closed team"]
    : role === "captain" ? (team.treasurer_id ? ["You're Captain", ...treasurerLine] : ["You're Captain & Treasurer"])
    : role === "treasurer" ? ["You're Treasurer", captainLine]
    : [captainLine, ...treasurerLine];
  // Team money the collector holds now (a positive net for him): Pay back waits until it covers the player.
  const collectorHolding = d.dues.find((y) => y.player_id === d.collector)?.net_paise ?? 0;
  // Dues by match (W14): chips once two or more matches are being collected.
  const collecting = collectingMatches(d.openDues, d.owedBack);
  const duesMatch = collecting.length > 1 && collecting.some((m) => m.match_id === duesFor) ? duesFor : null;
  // Players pay the collector by his UPI ID: without one there's no QR code on their Pay screen (4 Dec 2026, section R).
  const iCollect = d.myId === d.collector;
  const collectorRow = byId.get(d.collector);
  const collectorNeedsUpi = !team.closed_at && !!collectorRow && !collectorRow.upi_id;
  const treasurerUpiReminder = collectorNeedsUpi && role === "captain" && !iCollect && collectorRow?.phone
    ? waLink(upiReminderText(CONFIG.site, { name: collectorRow.full_name, teamName: team.name, captainName: fullName(team.captain_id) }),
        collectorRow.phone.replace(/\D/g, ""))
    : null;

  const rows = d.matches.map((m) => {
    const p = d.progress.get(m.id);
    return { m, stage: matchStage(m, manager, p), total: d.totals.get(m.id) ?? 0, p, share: d.mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  const done = rows.filter((r) => r.stage === "settled" && lockLabel(r.m, r.p) !== "archived");
  const archived = rows.filter((r) => r.stage === "settled" && lockLabel(r.m, r.p) === "archived");
  const player = d.roster.some((r) => r.player_id === d.myId);
  const duesShown = d.dues.filter((x) => x.net_paise !== 0 || x.pending_claims_paise > 0).sort((a, b) => b.net_paise - a.net_paise);
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "matches", label: "Matches", count: d.matches.length },
    ...(manager ? [{ id: "dues" as const, label: "Dues", count: sum.owing.length }] : []),
    { id: "squad", label: "Squad", count: active.length },
  ];

  // The scoreboard strip: the captain's money to collect, or the player's own.
  const facts: BoardFact[] = manager
    ? [
        { label: "To Collect", value: formatRupees(sum.toCollect), onPress: () => setTab("dues"), testID: "board-collect" },
        { label: "In Review", value: sum.pendingClaims > 0 ? String(sum.pendingClaims) : "None", onPress: () => router.push(`/team/${id}/payments`), testID: "board-review" },
        { label: "Collected", value: sum.anythingOwed ? `${sum.collectedPct}%` : "–", testID: "board-collected" },
      ]
    : [
        me.holding > 0 ? { label: "You Hold", value: formatRupees(me.holding) }
          : me.balance < 0 ? { label: "Owes You", value: formatRupees(-me.balance) }
          : { label: "You Owe", value: me.balance > 0 ? formatRupees(me.balance) : "Nothing" },
        { label: "Matches", value: String(d.matches.length) },
        { label: "Players", value: String(active.length) },
      ];
  const remind = manager && sum.owing.length > 0
    ? <PhotoButton title={`Remind ${sum.owing.length}`} icon={<WhatsAppIcon size={20} color={c.ctaInk} />} onPress={() => setTab("dues")} testID="team-remind" />
    : null;
  const payTitle = me.toPay > 0 ? `Pay ${formatRupees(me.toPay)}` : "Payment sent";
  const pay = me.balance > 0
    ? manager
      ? <SmallButton title={payTitle} primary={me.toPay > 0} icon={me.toPay > 0 ? undefined : <ClockIcon size={16} />} onPress={() => router.push(`/team/${id}/pay`)} testID="team-pay" />
      : <PhotoButton title={payTitle} glass={me.toPay <= 0} wide icon={me.toPay > 0 ? undefined : <ClockIcon size={18} color={c.ink} />}
          iconAfter={me.toPay > 0 ? <ArrowIcon size={20} color={c.ctaInk} /> : undefined} onPress={() => router.push(`/team/${id}/pay`)} testID="team-pay" />
    : null;
  const actions = manager ? remind : pay;
  // Ask who's playing (W28): the captain, up to 3 matches at a time.
  const canAsk = d.access.availabilityOpen && !team.closed_at && role === "captain" && d.playing.filter((x) => x.match_date >= todayIST()).length < 3;
  const moreItems = [
    { label: "Team Profile", onPress: () => router.push(`/team/${id}/squad`), testID: "team-profile" },
    ...(canAsk ? [{ label: "Ask Who's Playing", onPress: () => router.push(`/team/${id}/playing/new` as never), testID: "ask-playing" }] : []),
    ...(manager ? [{ label: "Payments", onPress: () => router.push(`/team/${id}/payments`), testID: "team-payments" }]
      : [{ label: "Your Payments", onPress: () => router.push("/payments") }]),
    ...(role === "captain" && !team.closed_at ? [{ label: "Share the Join Link", onPress: () => router.push(`/team/${id}/squad?join=1`) }] : []),
  ];

  return (
    <PavilionScreen flush testID="team-screen" onRefresh={() => q.refetch()} tabBar="teams" skyHeight={0}>
      <Ground photo="aerial" height={153.85} room={100} bright top={<>
        <GroundHead back backTo="/teams" space={[64, 148]} bell={<HeaderBell />}
          actions={<MoreMenu title={team.name} line={lines.join("\n")} badge={<TeamBadge name={team.name} logoUrl={team.logo_url} size={52} />} items={moreItems} />}>
          {/* The logo starts level with the name's first line, however many lines the name takes (owner, 25 Dec 2026). */}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, paddingTop: 12 }}>
            <View style={{ marginTop: 7 }}><TeamBadge name={team.name} logoUrl={team.logo_url} size={60} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <PhotoTitle>{team.name}</PhotoTitle>
              {lines.map((l) => <T key={l} style={[PHOTO_LINE, { color: c.ink, opacity: 0.85 }]}>{l}</T>)}
            </View>
          </View>
        </GroundHead>
        <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
          <Board facts={facts} />
          {actions ? <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }} testID="team-actions">{actions}</View> : null}
        </View>
      </>}>
        <GroundSheet>
          {team.closed_at && (
            <View style={{ marginBottom: 16 }}>
              <Note>This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.</Note>
            </View>
          )}
          {d.joinRequests > 0 && (
            <Notice count={d.joinRequests} title={d.joinRequests === 1 ? "Player wants to join" : "Players want to join"} onPress={() => router.push(`/team/${id}/squad`)}>
              They used your join link. Let them in, or decline.
            </Notice>
          )}
          {manager && pay && (
            <Card style={{ marginBottom: 12, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <T style={{ color: c.muted }}>Your own share{"  "}<T style={{ fontSize: 20, fontFamily: font.medium, color: c.ink, fontVariant: ["tabular-nums"] }}>{formatRupees(me.balance)}</T></T>
              {pay}
            </Card>
          )}
          {/* Owed money (owner, 10 Dec 2026, W9): who pays him back, and when. */}
          {!manager && !iCollect && me.holding === 0 && me.balance < 0 && (
            <Card style={{ marginBottom: 12, paddingHorizontal: 18, paddingVertical: 14 }}>
              <T style={{ color: c.muted, fontSize: 15, lineHeight: 21 }} testID="paid-back-note">
                {`${collectorRow?.full_name.split(" ")[0] ?? "Your collector"} collects the team's money, so he'll pay you back once the others have paid. You'll see it under Payments when he does. `}
                <T style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline" }} accessibilityRole="link"
                  onPress={() => router.push("/help?q=paid-back")}>How paying back works</T>
              </T>
            </Card>
          )}

          {collectorNeedsUpi && (iCollect || role === "captain") && (
            <View style={{ marginBottom: 12 }} testID="collector-needs-upi">
              <Note>
                {iCollect ? (
                  <>
                    <T style={{ color: c.goldInk, fontSize: 14.5, lineHeight: 20 }}>
                      <T style={{ color: c.goldInk, fontFamily: font.semibold }}>Add your UPI ID so players can pay you.</T> Until you do, there's no QR code on their Pay screen.
                    </T>
                    <Press onPress={() => router.push("/profile")} accessibilityRole="link" hitSlop={6} style={{ marginTop: 8 }} testID="add-upi">
                      <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Add UPI ID</T>
                    </Press>
                  </>
                ) : (
                  <>
                    <T style={{ color: c.goldInk, fontSize: 14.5, lineHeight: 20 }}>
                      <T style={{ color: c.goldInk, fontFamily: font.semibold }}>{collectorRow?.full_name}, your treasurer, hasn't added a UPI ID</T>, so players can't pay yet. Remind him, or pick another treasurer.
                    </T>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 8 }}>
                      {treasurerUpiReminder && (
                        <Press onPress={() => Linking.openURL(treasurerUpiReminder)} accessibilityRole="link" hitSlop={6} testID="treasurer-upi-reminder">
                          <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Remind on WhatsApp</T>
                        </Press>
                      )}
                      <Press onPress={() => router.push(`/team/${id}/squad`)} accessibilityRole="link" hitSlop={6} testID="pick-treasurer">
                        <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Pick another treasurer</T>
                      </Press>
                    </View>
                  </>
                )}
              </Note>
            </View>
          )}

          {/* Only when he can follow every step: while matches are locked to the admin, other captains can't. */}
          {role === "captain" && !team.closed_at && d.access.canCreateMatch && (
            <SetupChecklist teamId={id} players={active.length} matches={d.matches.length}
              hasCosts={[...d.totals.values()].some((t) => t > 0)} finalized={d.matches.some((m) => m.status === "finalized")}
              draftId={d.matches.find((m) => m.status === "draft")?.id ?? null} />
          )}

          {d.playing.length > 0 && <View style={{ marginBottom: 12 }}><AvailabilityCards rows={d.playing} /></View>}

          {tabs.length > 1 && <GlassTabs items={tabs.map((t) => ({ ...t, testID: `tab-${t.id}` }))} value={tab} onChange={setTab} style={{ marginBottom: 16 }} />}

          {tab === "matches" && (
            d.matches.length === 0 ? (
              <EmptyState title="No matches yet">
                {manager ? "After your next game, add it here with who played and what it cost." : "Matches you play in will show up here."}
              </EmptyState>
            ) : (
              <View style={{ gap: 12 }}>
                {open.length > 0 && <StageHeading help>Open</StageHeading>}
                {open.length > 0 && (
                  <View accessibilityLabel={manager ? "Open matches" : "Matches to pay for"} style={{ gap: 12 }}>
                    {open.map((r) => <MatchRow key={r.m.id} r={r} manager={manager} teamId={id} teamName={team.name} />)}
                  </View>
                )}
                {done.length > 0 && (
                  <>
                    <StageHeading help={open.length === 0} pad={open.length > 0}>{manager ? "Settled" : "Paid & done"}</StageHeading>
                    <MatchStack label={`${manager ? "Settled" : "Paid"} matches`} testID="stack-done"
                      tickets={done.map((r) => <DoneTicket key={r.m.id} m={r.m} total={r.total} my={r.share} collects={iCollect} player={player} />)} />
                  </>
                )}
                {archived.length > 0 && (
                  <>
                    <StageHeading help={open.length + done.length === 0} pad={open.length + done.length > 0}>Archived</StageHeading>
                    <MatchStack label="Archived matches" testID="stack-archived"
                      tickets={archived.map((r) => <DoneTicket key={r.m.id} m={r.m} total={r.total} my={r.share} collects={iCollect} player={player} />)} />
                  </>
                )}
              </View>
            )
          )}

          {tab === "dues" && manager && (
            <>
              <T style={{ marginBottom: 12, paddingHorizontal: 6, color: c.muted }}>
                {sum.owing.length > 0 ? `${sum.owing.length} player${sum.owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
                {sum.inReviewPaise > 0 ? `, ${formatRupees(sum.inReviewPaise)} In Review` : ""}
              </T>
              {d.dues.every((x) => x.owed_paise === 0 && x.net_paise === 0) ? (
                <EmptyState title="Nothing owed yet">Dues appear once you finalize a match.</EmptyState>
              ) : duesShown.length === 0 ? (
                <EmptyState title="All square">Everyone has paid, and nobody is owed anything.</EmptyState>
              ) : (
                <>
                  {collecting.length > 1 && <DuesMatchChips matches={collecting} selected={duesMatch} onPick={setDuesFor} />}
                  {duesMatch ? (
                    <MatchDuesList teamId={id} teamName={team.name} rows={matchDueRows(duesMatch, d.openDues, d.owedBack)}
                      people={new Map(d.dues.map((x) => [x.player_id, {
                        full_name: x.full_name, avatar_url: byId.get(x.player_id)?.avatar_url ?? null,
                        phone: byId.get(x.player_id)?.phone ?? null, net_paise: x.net_paise }]))}
                      owedTotal={new Map(d.dues.filter((x) => x.net_paise < 0).map((x) => [x.player_id, -x.net_paise]))}
                      collectorHolding={collectorHolding} progress={d.progress.get(duesMatch)} />
                  ) : (
                    <>
                      <Card style={{ overflow: "hidden" }} testID="dues-list">
                        {duesShown.map((x, i) => <DuesItem key={x.player_id} d={x} r={byId.get(x.player_id)} collector={d.collector} teamName={team.name}
                          teamId={id} me={d.myId} first={i === 0} collectorHolding={collectorHolding} />)}
                      </Card>
                      {duesShown.some((x) => duesRowLabel(x, d.collector).owes && !!byId.get(x.player_id)?.phone) && (
                        <T style={{ marginTop: 8, textAlign: "center", color: c.muted, fontSize: 15 }}>Tip: swipe a player left to remind them on WhatsApp</T>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}

          {(tab === "squad" || tabs.length === 1) && (
            <>
              {unverified > 0 && <T style={{ marginBottom: 12, paddingHorizontal: 6, color: c.muted }}>{active.length - unverified} verified, {unverified} not yet</T>}
              <Card style={{ paddingHorizontal: 18 }} testID="squad-list">
                {active.map((r, i) => (
                  <View key={r.player_id} style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                    <Avatar name={r.full_name} src={r.avatar_url} size={44} top />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
                        <PlayerName teamId={id} playerId={r.player_id} name={r.full_name} />
                        {r.verified ? <VerifiedBadge /> : null}
                        {r.player_id === d.myId ? <T style={{ color: c.muted }}>(You)</T> : null}
                      </View>
                      <T style={{ color: c.muted, fontSize: 14 }}>
                        {[r.role === "player" ? null : ROLE_LABEL[r.role], r.verified ? playerTypesLabel(r.player_types) : "Not verified yet"].filter(Boolean).join(", ") || "Player"}
                      </T>
                    </View>
                    <GradeBadge grade={r.pay_grade} size={34} />
                  </View>
                ))}
              </Card>
              <View style={{ marginTop: 14 }}>
                <Button variant="ghost" title={role === "captain" && !team.closed_at ? "Add Players and Manage Squad" : "View Team Profile"}
                  onPress={() => router.push(`/team/${id}/squad`)} testID="squad-card" />
              </View>
            </>
          )}
          {/* Team ID at the bottom, for everyone (4p, W4 item 7). */}
          {team.short_id ? (
            <T selectable style={{ marginTop: 24, textAlign: "center", color: c.muted, fontSize: 15 }} testID="team-short-id">
              Team ID : <T selectable style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{team.short_id}</T>
            </T>
          ) : null}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** The first group also explains the stages (owner, 24 Dec 2026). */
function StageHeading({ help, pad, children }: { help: boolean; pad?: boolean; children: string }) {
  const c = useColors();
  return (
    <ListHeading style={pad ? { paddingTop: 8 } : undefined} testID="stage-help"
      side={help ? <><T style={{ color: c.muted, fontSize: 14 }}>What each stage means</T><InfoTip id="stages" label="Draft, Collecting, Settled and Archived" /></> : undefined}>
      {children}
    </ListHeading>
  );
}

type MatchRowData = { m: MatchLite; stage: Stage; total: number; p: MatchProgress | undefined; share: MyPart | undefined };

/** An open match as a ticket: its stage and amount; the stub says what's left to collect or to pay. */
function MatchRow({ r, manager, teamId, teamName }: { r: MatchRowData; manager: boolean; teamId: string; teamName: string }) {
  const c = useColors();
  const [held, setHeld] = useState(false);
  const { m, stage, total, p } = r;
  const share = r.share?.paise;
  const date = dateParts(m.match_date);
  const status = { draft: "Draft", collecting: manager ? "Collecting" : "To pay", review: "In Review", settled: "" }[stage];
  const left = p ? p.due_paise - p.paid_paise : 0;
  const myLeft = p?.my_left_paise ?? 0;
  const myShare = p?.my_share_paise ?? share ?? 0;
  const asks = stage === "collecting" || stage === "review";
  const amount = manager
    ? stage === "draft" ? (total === 0 ? "no costs yet" : `${formatRupees(total)} so far`) : `${formatRupees(total)}${stage === "collecting" ? " total" : ""}`
    : asks ? (myLeft < myShare ? `${formatRupees(myShare - myLeft)} of ${formatRupees(myShare)} paid` : null)
    : share !== undefined ? formatRupees(share) : null;
  const line = { color: c.ink, opacity: 0.82, fontSize: 14, lineHeight: 20 };
  // Hold the ticket for its next steps (0.6.0).
  const quick: QuickAction[] = [
    { label: "Open match", onPress: () => router.push(`/match/${m.id}`), testID: "quick-open" },
    ...(!manager && stage === "collecting" && myLeft > 0 ? [{ label: `Pay ${formatRupees(myLeft)}`, onPress: () => router.push(`/team/${teamId}/pay`), testID: "quick-pay" }] : []),
    ...(manager && asks ? [{ label: "Collect: team payments", onPress: () => router.push(`/team/${teamId}/payments`), testID: "quick-collect" }] : []),
    ...(stage !== "draft" ? [{ label: "Every player's split", onPress: () => router.push(`/match/${m.id}/split`), testID: "quick-split" }] : []),
    ...(m.match_date >= todayIST() ? [{ label: "Add to calendar", testID: "quick-calendar", onPress: () => void Linking.openURL(calendarLink({
      title: `${teamName} vs ${m.opponent || "Match"}`, date: m.match_date, place: m.venue })) }] : []),
  ];
  return (
    <>
    <QuickSheet open={held} onClose={() => setHeld(false)} title={matchTitle(m)} actions={quick} />
    <Ticket title={matchTitle(m)} onPress={() => router.push(`/match/${m.id}`)} onLongPress={() => setHeld(true)} testID={`match-${m.id}`}
      accessibilityLabel={`${matchTitle(m)}, ${status}${amount ? `, ${amount}` : ""}`}
      stub={asks
        ? <TicketStub amount top={manager ? "To collect" : stage === "review" ? "In Review" : "You owe"} main={formatRupees(manager ? left : myLeft)} bottom={`${date.main} ${date.bottom}`} />
        : <TicketStub {...date} />}>
      {m.venue ? <T style={line}>{m.venue}</T> : null}
      <T style={line}><T style={{ ...line, opacity: 1, fontFamily: font.semibold }}>{status}</T>{amount ? `, ${amount}` : ""}</T>
      {manager && stage === "collecting" && p && p.players_due > 0 && (
        <>
          <View style={{ marginTop: 12, height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: c.stub }}>
            <View style={{ height: "100%", borderRadius: 3, backgroundColor: c.ink, width: `${Math.round((p.paid_paise / Math.max(1, p.due_paise)) * 100)}%` }} />
          </View>
          <T style={[line, { marginTop: 7 }]}>{p.players_paid} of {p.players_due} paid</T>
        </>
      )}
    </Ticket>
    </>
  );
}

/** A finished match: what it cost and my share, with the sign that says how it was settled. */
function DoneTicket({ m, total, my, collects, player }: { m: MatchLite; total: number; my: MyPart | undefined; collects: boolean; player: boolean }) {
  const c = useColors();
  const date = dateParts(m.match_date);
  const share = ticketShare(my, collects);
  const line = { color: c.ink, opacity: 0.82, fontSize: 14, lineHeight: 20 };
  const b = { fontFamily: font.semibold, color: c.ink, opacity: 1, fontVariant: ["tabular-nums" as const] };
  return (
    <Ticket look="lines" title={matchTitle(m)} stub={<TicketStub {...date} />} onPress={() => router.push(`/match/${m.id}`)} testID={`match-${m.id}`}
      accessibilityLabel={`${matchTitle(m)}, ${date.main} ${date.bottom}`}>
      {m.venue ? <T style={line}>{m.venue}</T> : null}
      <T style={[line, { marginTop: 2 }]}>Total Match Cost : <T style={[line, b]}>{formatRupees(total)}</T></T>
      {player && (
        <View style={{ marginTop: 2, flexDirection: "row", alignItems: "center", gap: 4 }} testID="your-share">
          <T style={line}>Your Share : <T style={[line, b]}>{share.text}</T></T>
          {share.label ? <View accessible accessibilityLabel={share.label}><PaidIcon size={16} color={share.label === "Waived" ? c.muted : c.pitch} /></View> : null}
        </View>
      )}
    </Ticket>
  );
}

/** One dues line, with Remind on WhatsApp for players who owe (the same message as the website's). */
function DuesItem({ d, r, collector, teamName, teamId, me, first, collectorHolding }: {
  d: DuesRow; r: RosterRow | undefined; collector: string; teamName: string; teamId: string; me: string | null; first: boolean;
  /** Team money the collector holds now: Pay back waits until it covers the player (11 Dec 2026). */
  collectorHolding: number;
}) {
  const c = useColors();
  const l = duesRowLabel(d, collector);
  const remind = l.owes && r?.phone
    ? waLink(reminderText(CONFIG.site, { name: d.full_name, teamName, amountPaise: d.net_paise }), r.phone.replace(/\D/g, ""))
    : null;
  const color = l.owes ? c.owe : (l.isCollector || l.holder) && d.net_paise > 0 ? c.ink : c.pitch;
  const open = remind ? () => void Linking.openURL(remind) : null;
  return (
    <SwipeRow testID={`dues-swipe-${d.player_id}`} action={open ? { label: "Remind", icon: <WhatsAppIcon size={18} color="#fff" />, onPress: open } : undefined}>
    <Row first={first} chevron={false} left={<Avatar name={d.full_name} src={r?.avatar_url} size={42} top />}
      title={d.full_name}
      subtitle={l.kind === "in_review" ? `${formatRupees(d.pending_claims_paise)} In Review` : l.text}
      right={
        // Collect / Pay back sit beside the amount, as on the website (owner, 17 Dec).
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Amount text={formatRupees(Math.abs(d.net_paise))} color={color} size={17} />
          {!l.isCollector && l.holder && d.net_paise > 0 && d.player_id !== me && (
            <SmallButton title="Collect" onPress={() => router.push(`/team/${teamId}/payments`)} />
          )}
          {!l.isCollector && d.net_paise < 0 && (
            // Live once the collector holds enough team money to cover this player (11 Dec 2026); until then greyed
            // (team Payments says how much is in hand, and offers "Pay from my own pocket").
            payBackReady(collectorHolding, -d.net_paise).ready
              ? <SmallButton primary title="Pay back" onPress={() => router.push(`/team/${teamId}/payments`)} />
              : <View style={{ opacity: 0.5 }}><SmallButton title="Pay back" testID="payback-later"
                  accessibilityLabel={`Pay back ${d.full_name} later: not enough team money in hand yet`} onPress={() => router.push(`/team/${teamId}/payments`)} /></View>
          )}
          {open && (
            <Press onPress={open} accessibilityRole="button" accessibilityLabel={`Remind ${d.full_name} on WhatsApp`} hitSlop={6}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.turf, alignItems: "center", justifyContent: "center" }}>
              <WhatsAppIcon size={20} color={c.pitch} />
            </Press>
          )}
        </View>
      } />
    </SwipeRow>
  );
}

