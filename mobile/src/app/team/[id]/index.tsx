import { useQuery } from "@tanstack/react-query";
import { SwipeRow } from "@/components/SwipeRow";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { matchTitle, shortDate } from "@shared/format";
import { lockLabel, matchStage, type MatchLite, type MatchProgress, type Stage } from "@shared/matches";
import { formatRupees } from "@shared/money/split";
import { reminderText, upiReminderText, waLink } from "@shared/share";
import { payBackReady } from "@shared/payback";
import { collectingMatches, matchDueRows } from "@shared/dues-by-match";
import { DuesMatchChips, MatchDuesList } from "@/components/DuesByMatch";
import { collectSummary, duesRowLabel, myTeamPosition, type DuesRow } from "@shared/teams";
import { HeaderBell } from "@/components/HeaderBell";
import { AddPersonIcon, CheckIcon, ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import {
  Amount, Avatar, Badge, Body, Card, Chip, EmptyState, CountUpAmount, HeroHeader, LabelMono, ListCard, Loading, Note, ObsCard, PavilionScreen, Row,
  SectionTitle, Segments, Shortcut, SkyPill, SmallButton, T, TeamBadge,
} from "@/components/pavilion";
import { CONFIG } from "@/lib/config";
import { loadTeam, type RosterRow } from "@/lib/data";
import { keys } from "@/lib/query";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";

const SHOW_SETTLED = 3;
type Tab = "matches" | "dues" | "squad";

/** One team (src/app/teams/[id]/page.tsx): the dark card, shortcuts, then Matches / Dues / Squad. */
export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.team(id), queryFn: () => loadTeam(id) });
  useScreenTiming("/app/team/[id]", !!q.data);
  const [tab, setTab] = useState<Tab>("matches");
  const [duesFor, setDuesFor] = useState<string | null>(null);
  const [moreSettled, setMoreSettled] = useState(false);
  const d = q.data;
  const manager = !!d?.manager;
  const sum = d ? collectSummary(d.dues, d.collector) : null;
  const me = d ? myTeamPosition(d.myRow, d.myId === d.collector) : null;

  if (d === null) {
    return (
      <PavilionScreen tabBar={false}>
        <HeroHeader back title="Team" tall={false} />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!d || !sum || !me) return <Loading error={q.error} onRetry={() => q.refetch()} back />;
  const { team, role } = d;
  const byId = new Map(d.roster.map((r) => [r.player_id, r]));
  const active = d.roster.filter((r) => r.member_status === "active");
  const unverified = active.filter((r) => !r.verified).length;
  const captainLine = `Captain : ${byId.get(team.captain_id)?.full_name ?? ""}`;
  const treasurer = byId.get(team.treasurer_id ?? "")?.full_name;
  const treasurerLine = treasurer ? `\nTreasurer : ${treasurer}` : "";
  const eyebrow = team.closed_at ? "Closed team"
    : role === "captain" ? (team.treasurer_id ? `You're Captain${treasurerLine}` : "You're Captain & Treasurer")
    : role === "treasurer" ? `You're Treasurer\n${captainLine}`
    : captainLine + treasurerLine;
  const canNewMatch = manager && !team.closed_at && d.access.canCreateMatch;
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
    ? waLink(upiReminderText(CONFIG.site, { name: collectorRow.full_name, teamName: team.name, captainName: byId.get(team.captain_id)?.full_name }),
        collectorRow.phone.replace(/\D/g, ""))
    : null;

  const rows = d.matches.map((m) => {
    const p = d.progress.get(m.id);
    return { m, stage: matchStage(m, manager, p), total: d.totals.get(m.id) ?? 0, p, share: d.mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  const done = rows.filter((r) => r.stage === "settled");
  const duesShown = d.dues.filter((x) => x.net_paise !== 0 || x.pending_claims_paise > 0).sort((a, b) => b.net_paise - a.net_paise);
  const shortcuts = [
    manager && sum.owing.length > 0 && { label: "Remind", icon: <WhatsAppIcon size={22} />, badge: sum.owing.length, go: () => setTab("dues") },
    manager && { label: "Approve", icon: <CheckIcon size={22} />, badge: sum.pendingClaims, go: () => router.push(`/team/${id}/payments`) },
    role === "captain" && !team.closed_at && { label: "Add player", icon: <AddPersonIcon size={22} />, go: () => router.push(`/team/${id}/squad`) },
    canNewMatch && { label: "New match", icon: <PlusIcon size={22} />, go: () => router.push(`/team/${id}/match/new`) },
  ].filter(Boolean) as { label: string; icon: React.ReactNode; badge?: number; go: () => void }[];
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "matches", label: "Matches", count: d.matches.length },
    ...(manager ? [{ id: "dues" as const, label: "Dues", count: sum.owing.length }] : []),
    { id: "squad", label: "Squad", count: active.length },
  ];
  const twoButtons = me.balance > 0 && manager;

  return (
    <PavilionScreen testID="team-screen" onRefresh={() => q.refetch()} tabBar="teams">
      <HeroHeader back eyebrow={eyebrow} bell={<HeaderBell />}
        right={<SkyPill title="Team profile" onPress={() => router.push(`/team/${id}/squad`)} testID="team-profile" />}
        title={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <TeamBadge name={team.name} logoUrl={team.logo_url} size={44} />
            <Text accessibilityRole="header" numberOfLines={2} style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9 }}>{team.name}</Text>
          </View>
        } />
      <Body>
        {team.closed_at && (
          <View style={{ marginTop: -64, marginBottom: 80 }}>
            <Note>This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.</Note>
          </View>
        )}
        <ObsCard testID="team-card">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            {manager && (
              <View accessibilityRole="image" accessibilityLabel={`${sum.collectedPct}% collected`}>
                <CollectedRing pct={sum.collectedPct} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <LabelMono color={obs.muted}>
                {manager ? "Still to collect" : me.holding > 0 ? "Team money you're holding" : me.balance > 0 ? "You owe this team" : me.balance < 0 ? "Team owes you" : "You owe nothing"}
              </LabelMono>
              <View style={{ marginTop: 8 }}>
                <CountUpAmount paise={manager ? sum.toCollect : me.holding || Math.abs(me.balance)} size={manager ? 37 : 45} decimals={!manager} testID="team-amount"
                  color={(manager ? sum.toCollect : me.balance) > 0 ? obs.ink : obs.pitch} />
              </View>
              <T style={{ color: obs.muted, fontSize: 13, marginTop: 6 }}>
                {d.matches.length} match{d.matches.length === 1 ? "" : "es"}
                {sum.inReviewPaise > 0 && manager ? <T style={{ color: obs.goldInk, fontSize: 13 }}> | {formatRupees(sum.inReviewPaise)} In Review</T> : null}
              </T>
            </View>
          </View>
          {manager && (
            <T style={{ color: obs.muted, fontSize: 14, marginTop: 16 }}>
              {sum.owing.length > 0 ? `${sum.owing.length} player${sum.owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
              {me.balance > 0 ? `. Your own share: ${formatRupees(me.toPay)}` : ""}
            </T>
          )}
          {/* Owed money (owner, 10 Dec 2026, W9): who pays him back, and when. */}
          {!manager && !iCollect && me.holding === 0 && me.balance < 0 && (
            <T style={{ color: obs.muted, fontSize: 14, lineHeight: 20, marginTop: 16 }} testID="paid-back-note">
              {`${collectorRow?.full_name.split(" ")[0] ?? "Your collector"} collects the team's money, so he'll pay you back once the others have paid. You'll see it under Payments when he does. `}
              <T style={{ color: obs.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link"
                onPress={() => router.push("/help?q=paid-back")}>How paying back works</T>
            </T>
          )}
          {(me.balance > 0 || manager) && (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              {me.balance > 0 && (
                <ObsButton primary={me.toPay > 0} flex={twoButtons} title={me.toPay > 0 ? `Pay ${formatRupees(me.toPay)}` : "Payment sent"}
                  onPress={() => router.push(`/team/${id}/pay`)} testID="team-pay" />
              )}
              {manager && (
                <ObsButton flex={twoButtons} title="Payments" badge={sum.pendingClaims} onPress={() => router.push(`/team/${id}/payments`)} testID="team-payments" />
              )}
            </View>
          )}
        </ObsCard>

        {collectorNeedsUpi && (iCollect || role === "captain") && (
          <View style={{ marginTop: 20 }} testID="collector-needs-upi">
            <Note>
              {iCollect ? (
                <>
                  <T style={{ color: c.goldInk, fontSize: 14.5, lineHeight: 20 }}>
                    <T style={{ color: c.goldInk, fontFamily: font.semibold }}>Add your UPI ID so players can pay you.</T> Until you do, there's no QR code on their Pay screen.
                  </T>
                  <Pressable onPress={() => router.push("/profile")} accessibilityRole="link" hitSlop={6} style={{ marginTop: 8 }} testID="add-upi">
                    <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Add UPI ID</T>
                  </Pressable>
                </>
              ) : (
                <>
                  <T style={{ color: c.goldInk, fontSize: 14.5, lineHeight: 20 }}>
                    <T style={{ color: c.goldInk, fontFamily: font.semibold }}>{collectorRow?.full_name}, your treasurer, hasn't added a UPI ID</T>, so players can't pay yet. Remind him, or pick another treasurer.
                  </T>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 8 }}>
                    {treasurerUpiReminder && (
                      <Pressable onPress={() => Linking.openURL(treasurerUpiReminder)} accessibilityRole="link" hitSlop={6} testID="treasurer-upi-reminder">
                        <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Remind on WhatsApp</T>
                      </Pressable>
                    )}
                    <Pressable onPress={() => router.push(`/team/${id}/squad`)} accessibilityRole="link" hitSlop={6} testID="pick-treasurer">
                      <T style={{ color: c.goldInk, fontFamily: font.semibold, textDecorationLine: "underline" }}>Pick another treasurer</T>
                    </Pressable>
                  </View>
                </>
              )}
            </Note>
          </View>
        )}

        {shortcuts.length > 0 && (
          <View accessibilityLabel="Team shortcuts" style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 22 }}>
            {shortcuts.map((x) => <Shortcut key={x.label} icon={x.icon} label={x.label} badge={x.badge} onPress={x.go} testID={`shortcut-${x.label}`} />)}
          </View>
        )}

        {tabs.length > 1 && <View style={{ marginTop: 24 }}><Segments items={tabs} value={tab} onChange={setTab} /></View>}

        {tab === "matches" && (
          <>
            <SectionTitle right={canNewMatch ? <SmallButton title="New match" icon={<PlusIcon size={16} />} onPress={() => router.push(`/team/${id}/match/new`)} testID="new-match" /> : undefined}
              tip={<InfoTip id="stages" label="Draft, Collecting, Settled and Archived" />}>
              Matches
            </SectionTitle>
            {d.matches.length === 0 ? (
              <EmptyState title="No matches yet">
                {manager ? "After your next game, add it here with who played and what it cost." : "Matches you play in will show up here."}
              </EmptyState>
            ) : (
              <View style={{ gap: 10 }}>
                {open.length > 0 && <View accessibilityLabel={manager ? "Open matches" : "Matches to pay for"} style={{ gap: 10 }}>{open.map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}</View>}
                {done.length > 0 && (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingTop: open.length ? 8 : 0 }}>
                      <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>{manager ? "Settled" : "Paid & done"}</T>
                      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
                    </View>
                    {(moreSettled ? done : done.slice(0, SHOW_SETTLED)).map((r) => <MatchRow key={r.m.id} r={r} manager={manager} />)}
                    {done.length > SHOW_SETTLED && (
                      <Pressable onPress={() => setMoreSettled((v) => !v)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
                        <T style={{ fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>
                          {moreSettled ? "Show fewer" : `Show ${done.length - SHOW_SETTLED} more ${manager ? "settled" : "paid"} match${done.length - SHOW_SETTLED === 1 ? "" : "es"}`}
                        </T>
                      </Pressable>
                    )}
                  </>
                )}
              </View>
            )}
          </>
        )}

        {tab === "dues" && manager && (
          <>
            <SectionTitle>Dues</SectionTitle>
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
                  <ListCard label="Dues">
                    {duesShown.map((x, i) => <DuesItem key={x.player_id} d={x} r={byId.get(x.player_id)} collector={d.collector} teamName={team.name}
                      teamId={id} me={d.myId} first={i === 0} collectorHolding={collectorHolding} />)}
                  </ListCard>
                  {duesShown.some((x) => duesRowLabel(x, d.collector).owes && !!byId.get(x.player_id)?.phone) && (
                    <T style={{ marginTop: 8, textAlign: "center", color: c.muted, fontSize: 12 }}>Tip: swipe a player left to remind them on WhatsApp</T>
                  )}
                  </>
                )}
              </>
            )}
          </>
        )}

        {(tab === "squad" || tabs.length === 1) && (
          <>
            <SectionTitle>Squad</SectionTitle>
            {/* "12 players" and "View & manage" on one line, the faces on their own full-width line below, as many as
                fit, then "+N" (owner, 17 Dec: the button covered the faces). The whole card opens the squad. */}
            <Card>
              <Pressable onPress={() => router.push(`/team/${id}/squad`)} accessibilityRole="button" testID="squad-card"
                accessibilityLabel={role === "captain" ? "View and manage squad" : "View squad"}
                style={({ pressed }) => ({ padding: 16, gap: 12, opacity: pressed ? 0.85 : 1 })}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <T style={{ flex: 1, fontFamily: font.semibold, fontSize: 18 }}>{active.length} player{active.length === 1 ? "" : "s"}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>{role === "captain" ? "View & manage" : "View squad"}</Text>
                    <ChevronIcon size={16} color={c.muted} />
                  </View>
                </View>
                <Faces people={active} ring={c.card} wash={c.wash} muted={c.muted} />
                {unverified > 0 && <T style={{ color: c.muted, fontSize: 12 }}>{active.length - unverified} verified, {unverified} not yet</T>}
              </Pressable>
            </Card>
          </>
        )}
        {/* Team ID at the bottom, for everyone (4p, W4 item 7). */}
        {team.short_id ? (
          <T selectable style={{ marginTop: 32, textAlign: "center", color: c.faint, fontSize: 12 }} testID="team-short-id">
            Team ID : <T selectable style={{ color: c.faint, fontSize: 12, fontFamily: font.mono }}>{team.short_id}</T>
          </T>
        ) : null}
      </Body>
    </PavilionScreen>
  );
}

/** The white "Collected" ring on the dark card. */
function CollectedRing({ pct }: { pct: number }) {
  const size = 88, w = 6, r = (size - w) / 2, len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Path d={`M ${size / 2} ${w / 2} a ${r} ${r} 0 1 1 0 ${2 * r} a ${r} ${r} 0 1 1 0 ${-2 * r}`} stroke="rgba(255,255,255,0.14)" strokeWidth={w} fill="none" />
        <Path d={`M ${size / 2} ${w / 2} a ${r} ${r} 0 1 1 0 ${2 * r} a ${r} ${r} 0 1 1 0 ${-2 * r}`} stroke="#fff" strokeWidth={w} fill="none"
          strokeDasharray={`${(len * Math.max(0, Math.min(100, pct))) / 100} ${len}`} />
      </Svg>
      <Text style={{ color: obs.ink, fontFamily: font.light, fontSize: 26, letterSpacing: -0.8 }}>{pct}<Text style={{ fontSize: 14, opacity: 0.7 }}>%</Text></Text>
      <LabelMono color={obs.muted} style={{ fontSize: 9 }}>Collected</LabelMono>
    </View>
  );
}

function ObsButton({ title, onPress, primary, flex, badge, testID }: { title: string; onPress: () => void; primary?: boolean; flex?: boolean; badge?: number; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={({ pressed }) => ({ flex: 1, minHeight: 50, borderRadius: 999, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
        backgroundColor: primary ? "#f2f4f7" : "rgba(255,255,255,0.08)", borderWidth: primary ? 0 : 1, borderColor: "rgba(255,255,255,0.1)",
        transform: [{ scale: pressed ? 0.98 : 1 }], maxWidth: flex ? undefined : "100%" })}>
      <T style={{ color: primary ? "#0b0f14" : obs.ink, fontFamily: font.semibold, fontSize: 16 }}>{title}</T>
      {badge ? <Badge n={badge} ring="transparent" style={{ position: "relative", top: 0, right: 0 }} /> : null}
    </Pressable>
  );
}

function MatchRow({ r, manager }: {
  r: { m: MatchLite; stage: Stage; total: number; p: MatchProgress | undefined; share: number | undefined }; manager: boolean;
}) {
  const c = useColors();
  const { m, stage, total, p, share } = r;
  const [day, mon] = shortDate(m.match_date).split(" ");
  const card = {
    draft: { borderWidth: 1.5, borderStyle: "dashed" as const, borderColor: c.line, backgroundColor: c.dark ? "rgba(16,21,28,0.6)" : "rgba(255,255,255,0.6)" },
    collecting: { borderWidth: 1, borderColor: c.line, backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 2 },
    review: { borderWidth: 1, borderColor: c.goldLine, backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 2 },
    settled: { borderWidth: 1, borderColor: c.line, backgroundColor: c.dark ? "rgba(16,21,28,0.7)" : "rgba(255,255,255,0.7)" },
  }[stage];
  const tile = { draft: [c.wash, c.muted], collecting: [c.cta, c.ctaInk], review: [c.goldSoft, c.goldInk], settled: [c.turf, c.pitch] }[stage];
  const tag = {
    draft: <Chip>Draft</Chip>,
    collecting: <Chip tone="gold">{manager ? "Collecting" : "To pay"}</Chip>,
    review: <Chip tone="gold">In Review</Chip>,
    settled: share === undefined && !manager ? <Chip>Didn&apos;t play</Chip>
      // He played but pays nothing: "Waived", not "Paid" (4p, W3 item 4).
      : share === 0 && !manager ? <Chip tone="gold">Waived</Chip>
      : lockLabel(m, p) === "archived" ? <Chip>Archived</Chip> : <Chip tone="green">{manager ? "Settled" : "Paid"}</Chip>,
  }[stage];
  const left = p ? p.due_paise - p.paid_paise : 0;
  const myLeft = p?.my_left_paise ?? 0;
  const myShare = p?.my_share_paise ?? share ?? 0;
  let amount: React.ReactNode = null;
  if (manager) {
    if (stage === "collecting") amount = <Amt v={formatRupees(left)} color={c.owe} sub="to collect" />;
    else if (stage === "draft" && total === 0) amount = <T style={{ color: c.muted, fontSize: 12 }}>No costs yet</T>;
    else amount = <Amt v={formatRupees(total)} color={stage === "settled" ? c.muted : c.ink} sub={stage === "draft" ? "so far" : undefined} />;
  } else if (stage === "collecting" || stage === "review") {
    amount = <Amt v={formatRupees(myLeft)} color={stage === "review" ? c.goldInk : c.owe}
      sub={myLeft < myShare ? `${formatRupees(myShare - myLeft)} of ${formatRupees(myShare)} paid` : stage === "review" ? "In Review" : "You owe"} />;
  } else if (share !== undefined) {
    amount = <Amt v={formatRupees(share)} color={c.muted} />;
  }
  return (
    <Pressable onPress={() => router.push(`/match/${m.id}`)} accessibilityRole="button" testID={`match-${m.id}`}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 24, paddingHorizontal: 14, paddingVertical: 14, transform: [{ scale: pressed ? 0.99 : 1 }] }, card]}>
      <View style={{ width: 52, paddingVertical: 8, borderRadius: 16, alignItems: "center", backgroundColor: tile[0] }} accessibilityElementsHidden>
        <Text style={{ color: tile[1], fontSize: 22, lineHeight: 24, fontFamily: font.regular }}>{day}</Text>
        <LabelMono color={tile[1]} style={{ fontSize: 10, opacity: 0.8, marginTop: 2 }}>{mon}</LabelMono>
        {stage === "settled" && (
          <View style={{ position: "absolute", right: -6, top: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: c.pitch, borderWidth: 2, borderColor: c.card, alignItems: "center", justifyContent: "center" }}>
            <CheckIcon size={11} color={c.card} strokeWidth={2.4} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 17, opacity: stage === "settled" ? 0.8 : 1 }}>{matchTitle(m)}</T>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", marginTop: 3 }}>
          {tag}
          {m.venue ? <T numberOfLines={1} style={{ color: c.muted, fontSize: 14, flexShrink: 1 }}>{m.venue}</T> : null}
        </View>
        {manager && stage === "collecting" && p && p.players_due > 0 && (
          <View style={{ marginTop: 8 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.wash, overflow: "hidden" }}>
              <View style={{ height: "100%", borderRadius: 3, backgroundColor: c.ink, width: `${Math.round((p.paid_paise / Math.max(1, p.due_paise)) * 100)}%` }} />
            </View>
            <T style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold, marginTop: 4 }}>{p.players_paid} of {p.players_due} paid, {formatRupees(total)} total</T>
          </View>
        )}
      </View>
      {amount}
      <ChevronIcon size={18} color={c.muted} />
    </Pressable>
  );
}

function Amt({ v, color, sub }: { v: string; color: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Amount text={v} color={color} size={17} />
      {sub ? <T style={{ color: c.muted, fontSize: 12 }}>{sub}</T> : null}
    </View>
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
    <Row first={first} chevron={false} left={<Avatar name={d.full_name} src={r?.avatar_url} size={42} />}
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
            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Remind ${d.full_name} on WhatsApp`} hitSlop={6}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.turf, alignItems: "center", justifyContent: "center" }}>
              <WhatsAppIcon size={20} color={c.pitch} />
            </Pressable>
          )}
        </View>
      } />
    </SwipeRow>
  );
}

/** A row of overlapping faces across the card's width: as many as fit, then "+N" for the rest. */
function Faces({ people, ring, wash, muted }: { people: RosterRow[]; ring: string; wash: string; muted: string }) {
  const [w, setW] = useState(0);
  const SIZE = 38; const STEP = SIZE - 6;
  const fit = w ? Math.max(1, Math.floor((w - SIZE) / STEP) + 1) : 0;
  const shown = people.length > fit ? Math.max(0, fit - 1) : people.length;
  const rest = people.length - shown;
  return (
    <View style={{ flexDirection: "row", height: SIZE }} onLayout={(e) => setW(e.nativeEvent.layout.width)} testID="squad-faces">
      {w ? people.slice(0, shown).map((r, i) => (
        <View key={r.player_id} style={{ marginLeft: i ? -6 : 0, borderRadius: SIZE / 2, borderWidth: 2, borderColor: ring }}>
          <Avatar name={r.full_name} src={r.avatar_url} size={SIZE - 4} />
        </View>
      )) : null}
      {w && rest > 0 ? (
        <View style={{ marginLeft: shown ? -6 : 0, height: SIZE, minWidth: SIZE, paddingHorizontal: 6, borderRadius: SIZE / 2, borderWidth: 2, borderColor: ring,
          backgroundColor: wash, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: muted, fontFamily: font.bold, fontSize: 12 }}>+{rest}</Text>
        </View>
      ) : null}
    </View>
  );
}
