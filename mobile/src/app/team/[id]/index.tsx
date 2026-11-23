import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { matchTitle, shortDate } from "@shared/format";
import { isArchived, matchStage, stageTag, type MatchLite, type MatchProgress, type Stage } from "@shared/matches";
import { formatRupees } from "@shared/money/split";
import { reminderText, waLink } from "@shared/share";
import { collectSummary, duesRowLabel, myTeamPosition, type DuesRow } from "@shared/teams";
import {
  Avatar, Chip, DarkCard, EmptyState, Icon, Label, ListCard, Loading, NoteBox, RefreshScreen, Row, SectionTitle, SmallButton, TeamBadge,
  TopBar, dark,
} from "@/components/kit";
import { CONFIG } from "@/lib/config";
import { loadTeam, type RosterRow } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const SHOW_SETTLED = 3;

/** One team (src/app/teams/[id]/page.tsx): the dark card, matches, dues for captains/treasurers, and the squad. */
export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.team(id), queryFn: () => loadTeam(id) });
  const [moreSettled, setMoreSettled] = useState(false);
  if (q.data === null) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar back title="Team" />
        <View style={{ padding: 16 }}><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></View>
      </View>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const { team, role, manager } = d;
  const iCollect = d.myId === d.collector;
  const me = myTeamPosition(d.myRow, iCollect);
  const sum = collectSummary(d.dues, d.collector);
  const byId = new Map(d.roster.map((r) => [r.player_id, r]));
  const active = d.roster.filter((r) => r.member_status === "active");
  const unregistered = active.filter((r) => !r.verified).length;
  const eyebrow = team.closed_at
    ? "Closed team"
    : role === "captain" && !team.treasurer_id
      ? "You're captain & treasurer"
      : role !== "player" ? `You're ${role}` : `Captain ${byId.get(team.captain_id)?.full_name ?? ""}`;

  const rows = d.matches.map((m) => {
    const p = d.progress.get(m.id);
    return { m, stage: matchStage(m, manager, p), total: d.totals.get(m.id) ?? 0, p, share: d.mine.get(m.id) };
  });
  const open = rows.filter((r) => r.stage !== "settled");
  const done = rows.filter((r) => r.stage === "settled");
  const duesShown = d.dues.filter((x) => x.net_paise !== 0 || x.pending_claims_paise > 0).sort((a, b) => b.net_paise - a.net_paise);

  return (
    <RefreshScreen testID="team-screen" onRefresh={() => q.refetch()} header={
      <TopBar back eyebrow={eyebrow} title={team.name}
        right={<SmallButton title="Team profile" onPress={() => router.push(`/team/${id}/squad`)} testID="team-profile" />} />
    }>
      {team.closed_at && (
        <NoteBox tone="gold">This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.</NoteBox>
      )}

      <DarkCard>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          {manager ? (
            <View accessibilityRole="image" accessibilityLabel={`${sum.collectedPct}% collected`}
              style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 6, borderColor: sum.collectedPct >= 100 ? "#fff" : "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: dark.text, fontFamily: font.heavy, fontSize: 22 }}>{sum.collectedPct}%</Text>
              <Text style={{ color: dark.muted, fontSize: 9, fontFamily: font.semibold }}>COLLECTED</Text>
            </View>
          ) : (
            <TeamBadge name={team.name} logoUrl={team.logo_url} size={56} />
          )}
          <View style={{ flex: 1 }}>
            <Label color={dark.muted}>
              {manager ? "Still to collect" : me.holding > 0 ? "Team money you're holding" : me.balance > 0 ? "You owe this team" : me.balance < 0 ? "Team owes you" : "You owe nothing"}
            </Label>
            <Text testID="team-amount" style={{ color: (manager ? sum.toCollect : me.balance) > 0 ? dark.text : dark.green, fontFamily: font.heavy, fontSize: manager ? 34 : 40 }}>
              {formatRupees(manager ? sum.toCollect : me.holding || Math.abs(me.balance))}
            </Text>
            <Text style={{ color: dark.muted, fontSize: 13 }}>
              {d.matches.length} match{d.matches.length === 1 ? "" : "es"}
              {sum.inReviewPaise > 0 && manager ? <Text style={{ color: dark.gold }}> · {formatRupees(sum.inReviewPaise)} In Review</Text> : null}
            </Text>
          </View>
        </View>
        {manager && (
          <Text style={{ color: dark.muted, fontSize: 14 }}>
            {sum.owing.length > 0 ? `${sum.owing.length} player${sum.owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
            {me.balance > 0 ? `. Your own share: ${formatRupees(me.toPay)}` : ""}
          </Text>
        )}
        {(me.balance > 0 || manager) && (
          <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: dark.line, paddingTop: 12 }}>
            {me.balance > 0 && (
              <DarkButton primary={me.toPay > 0} title={me.toPay > 0 ? `Pay ${formatRupees(me.toPay)}` : "Payment sent"}
                onPress={() => openSite(`/teams/${id}/pay`)} testID="team-pay" />
            )}
            {manager && (
              <DarkButton title={sum.pendingClaims > 0 ? `Payments (${sum.pendingClaims})` : "Payments"} onPress={() => openSite(`/teams/${id}/payments`)} />
            )}
          </View>
        )}
      </DarkCard>

      <SectionTitle right={manager && !team.closed_at && d.access.canCreateMatch
        ? <SmallButton title="+ New match" onPress={() => openSite(`/teams/${id}/matches/new`)} /> : undefined}>Matches</SectionTitle>
      {d.matches.length === 0 ? (
        <EmptyState title="No matches yet">
          {manager ? "After your next game, add it here with who played and what it cost." : "Matches your team plays will show up here."}
        </EmptyState>
      ) : (
        <>
          {open.length > 0 && <ListCard label={manager ? "Open matches" : "Matches to pay for"}>{open.map((r, i) => <MatchRow key={r.m.id} r={r} manager={manager} first={i === 0} />)}</ListCard>}
          {done.length > 0 && (
            <>
              <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, marginTop: 4 }}>{manager ? "Settled" : "Paid & done"}</Text>
              <ListCard label={manager ? "Settled matches" : "Paid matches"}>
                {(moreSettled ? done : done.slice(0, SHOW_SETTLED)).map((r, i) => <MatchRow key={r.m.id} r={r} manager={manager} first={i === 0} />)}
              </ListCard>
              {done.length > SHOW_SETTLED && (
                <Pressable onPress={() => setMoreSettled((v) => !v)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline" }}>
                    {moreSettled ? "Show fewer" : `Show ${done.length - SHOW_SETTLED} more ${manager ? "settled" : "paid"} match${done.length - SHOW_SETTLED === 1 ? "" : "es"}`}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </>
      )}

      {manager && (
        <>
          <SectionTitle>Dues</SectionTitle>
          {d.dues.every((x) => x.owed_paise === 0 && x.net_paise === 0) ? (
            <EmptyState title="Nothing owed yet">Dues appear once you finalize a match.</EmptyState>
          ) : duesShown.length === 0 ? (
            <EmptyState title="All square">Everyone has paid, and nobody is owed anything.</EmptyState>
          ) : (
            <ListCard label="Dues">
              {duesShown.map((x, i) => <DuesItem key={x.player_id} d={x} r={byId.get(x.player_id)} collector={d.collector} teamName={team.name}
                teamId={id} me={d.myId} first={i === 0} />)}
            </ListCard>
          )}
        </>
      )}

      <SectionTitle>Squad</SectionTitle>
      <ListCard>
        <Row first onPress={() => router.push(`/team/${id}/squad`)} testID="squad-card"
          title={`${active.length} player${active.length === 1 ? "" : "s"}`}
          subtitle={
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row" }}>
                {active.slice(0, 5).map((r, i) => (
                  <View key={r.player_id} style={{ marginLeft: i ? -6 : 0, borderRadius: 18, borderWidth: 2, borderColor: c.card }}>
                    <Avatar name={r.full_name} src={r.avatar_url} size={32} />
                  </View>
                ))}
                {active.length > 5 && <Text style={{ marginLeft: 6, alignSelf: "center", color: c.muted, fontFamily: font.bold }}>+{active.length - 5}</Text>}
              </View>
              {unregistered > 0 && <Text style={{ color: c.muted, fontSize: 12 }}>{active.length - unregistered} registered, {unregistered} not yet</Text>}
            </View>
          }
          right={<Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14 }}>{role === "captain" ? "View & Manage" : "View Squad"}</Text>} />
      </ListCard>
    </RefreshScreen>
  );
}

function DarkButton({ title, onPress, primary, testID }: { title: string; onPress: () => void; primary?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 999, alignItems: "center", justifyContent: "center",
        backgroundColor: primary ? "#f2f4f7" : "rgba(255,255,255,0.08)", borderWidth: primary ? 0 : 1, borderColor: dark.line, opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ color: primary ? "#0b0f14" : dark.text, fontFamily: font.bold, fontSize: 15 }}>{title}</Text>
    </Pressable>
  );
}

function MatchRow({ r, manager, first }: {
  r: { m: MatchLite; stage: Stage; total: number; p: MatchProgress | undefined; share: number | undefined }; manager: boolean; first: boolean;
}) {
  const c = useColors();
  const { m, stage, total, p, share } = r;
  const [day, mon] = shortDate(m.match_date).split(" ");
  const tag = stageTag(stage, manager, share !== undefined, isArchived(m));
  const left = p ? p.due_paise - p.paid_paise : 0;
  const myLeft = p?.my_left_paise ?? 0;
  const myShare = p?.my_share_paise ?? share ?? 0;
  const tile = { draft: [c.wash, c.muted], collecting: [c.cta, c.ctaInk], review: [c.goldSoft, c.goldInk], settled: [c.turf, c.pitch] }[stage];
  let amount: React.ReactNode = null;
  if (manager) {
    if (stage === "collecting") amount = <Amt v={formatRupees(left)} color={c.owe} sub="to collect" />;
    else if (stage === "draft" && total === 0) amount = <Text style={{ color: c.muted, fontSize: 12 }}>No costs yet</Text>;
    else amount = <Amt v={formatRupees(total)} color={c.ink} sub={stage === "draft" ? "so far" : undefined} />;
  } else if (stage === "collecting" || stage === "review") {
    amount = <Amt v={formatRupees(myLeft)} color={stage === "review" ? c.goldInk : c.owe}
      sub={myLeft < myShare ? `${formatRupees(myShare - myLeft)} of ${formatRupees(myShare)} paid` : stage === "review" ? "In Review" : "You owe"} />;
  } else if (share !== undefined) {
    amount = <Amt v={formatRupees(share)} color={c.muted} />;
  }
  return (
    <Row first={first} onPress={() => openSite(`/matches/${m.id}`)} testID={`match-${m.id}`}
      left={
        <View style={{ width: 52, paddingVertical: 8, borderRadius: 16, alignItems: "center", backgroundColor: tile[0] }} accessibilityElementsHidden>
          <Text style={{ color: tile[1], fontSize: 21, fontFamily: font.regular }}>{day}</Text>
          <Text style={{ color: tile[1], fontSize: 10, fontFamily: font.semibold, opacity: 0.8 }}>{mon?.toUpperCase()}</Text>
        </View>
      }
      title={matchTitle(m)}
      subtitle={
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Chip tone={tag.tone === "muted" ? "neutral" : tag.tone}>{tag.text}</Chip>
            {m.venue ? <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13, flexShrink: 1 }}>{m.venue}</Text> : null}
          </View>
          {manager && stage === "collecting" && p && p.players_due > 0 && (
            <Text style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold }}>{p.players_paid} of {p.players_due} paid, {formatRupees(total)} total</Text>
          )}
        </View>
      }
      right={amount} />
  );
}

function Amt({ v, color, sub }: { v: string; color: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Text style={{ color, fontFamily: font.bold, fontSize: 16 }}>{v}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 12 }}>{sub}</Text> : null}
    </View>
  );
}

/** One dues line, with Remind on WhatsApp for players who owe (the same message as the website's). */
function DuesItem({ d, r, collector, teamName, teamId, me, first }: {
  d: DuesRow; r: RosterRow | undefined; collector: string; teamName: string; teamId: string; me: string | null; first: boolean;
}) {
  const c = useColors();
  const l = duesRowLabel(d, collector);
  const remind = l.owes && r?.phone
    ? waLink(reminderText(CONFIG.site, { name: d.full_name, teamName, amountPaise: d.net_paise }), r.phone.replace(/\D/g, ""))
    : null;
  const color = l.owes ? c.owe : (l.isCollector || l.holder) && d.net_paise > 0 ? c.ink : c.pitch;
  return (
    <Row first={first} chevron={false} left={<Avatar name={d.full_name} src={r?.avatar_url} size={40} />}
      title={d.full_name}
      subtitle={l.kind === "in_review" ? `${formatRupees(d.pending_claims_paise)} In Review` : l.text}
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ color, fontFamily: font.bold, fontSize: 16 }}>{formatRupees(Math.abs(d.net_paise))}</Text>
          {remind && (
            <Pressable onPress={() => Linking.openURL(remind)} accessibilityRole="button" accessibilityLabel={`Remind ${d.full_name} on WhatsApp`} hitSlop={6}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.turf, alignItems: "center", justifyContent: "center" }}>
              <Icon name="logo-whatsapp" size={20} color={c.pitch} />
            </Pressable>
          )}
        </View>
      }>
      {!l.isCollector && l.holder && d.net_paise > 0 && d.player_id !== me && (
        <View style={{ paddingLeft: 52 }}><SmallButton title="Collect" onPress={() => openSite(`/teams/${teamId}/payments`)} /></View>
      )}
      {!l.isCollector && d.net_paise < 0 && (
        <View style={{ paddingLeft: 52 }}><SmallButton primary title="Pay back" onPress={() => openSite(`/teams/${teamId}/payments`)} /></View>
      )}
    </Row>
  );
}
