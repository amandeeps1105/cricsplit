import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import { ROLE_LABEL, teamsListMoney, type TeamMoney } from "@shared/teams";
import { HeaderBell } from "@/components/HeaderBell";
import { TeamAmount } from "@/components/TeamAmount";
import {
  Chip, DarkCard, EmptyState, Icon, Label, ListCard, Loading, RefreshScreen, Row, SmallButton, TeamBadge, TopBar, dark,
} from "@/components/kit";
import { loadTeams } from "@/lib/data";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Teams: the team that needs you most on the dark card, the rest below, closed teams folded away. */
export default function Teams() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.teams, queryFn: loadTeams });
  const [showClosed, setShowClosed] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const { teams, counts, access, dues, myId } = q.data;
  const money = teamsListMoney(dues, teams, myId);
  const open = teams.filter((t) => !t.closed_at);
  const closed = teams.filter((t) => t.closed_at);
  const featured = [...open].sort((a, b) =>
    ((money.get(b.id)?.owe ?? 0) - (money.get(a.id)?.owe ?? 0)) || ((money.get(b.id)?.holding ?? 0) - (money.get(a.id)?.holding ?? 0)))[0];
  const fm = featured ? money.get(featured.id) : undefined;
  const showFeatured = !!featured && !!fm && (fm.owe > 0 || fm.holding > 0);
  const rest = showFeatured ? open.filter((t) => t.id !== featured.id) : open;

  return (
    <RefreshScreen testID="teams-screen" onRefresh={() => q.refetch()} header={
      <TopBar title="Teams" eyebrow="Your squads" right={
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {access.canCreateTeam && <SmallButton title="+ New team" onPress={() => router.push("/team/new")} testID="new-team" />}
          <HeaderBell />
        </View>
      } />
    }>
      {teams.length === 0 ? (
        <EmptyState title="No teams yet">
          {access.canCreateTeam ? "Create your team, or ask your captain to add your number." : "Your team shows up here once your captain adds your number."}
        </EmptyState>
      ) : (
        <>
          {showFeatured && featured && fm && (
            <Pressable onPress={() => router.push(`/team/${featured.id}`)} accessibilityRole="button" testID="featured-team">
              <DarkCard>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <TeamBadge name={featured.name} logoUrl={featured.logo_url} size={48} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: dark.text, fontFamily: font.bold, fontSize: 18 }}>{featured.name}</Text>
                    <Text style={{ color: dark.muted, fontSize: 13 }}>{ROLE_LABEL[featured.role]} · {counts.get(featured.id) ?? 0} players</Text>
                  </View>
                  <Icon name="chevron-forward" size={18} color={dark.muted} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 10 }}>
                  <View>
                    <Label color={dark.muted}>{fm.owe > 0 ? "You owe" : "Team money you hold"}</Label>
                    <Text style={{ color: dark.text, fontFamily: font.heavy, fontSize: 36 }}>{formatRupees(fm.owe > 0 ? fm.owe : fm.holding)}</Text>
                  </View>
                  {fm.owe > 0 && <Chip tone="gold">Pay now</Chip>}
                </View>
              </DarkCard>
            </Pressable>
          )}
          {rest.length > 0 && (
            <ListCard label="Teams">
              {rest.map((t, i) => <TeamRow key={t.id} first={i === 0} team={t} players={counts.get(t.id) ?? 0} money={money.get(t.id)} />)}
            </ListCard>
          )}
          {closed.length > 0 && (
            <>
              <Pressable onPress={() => setShowClosed((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showClosed }}
                style={{ marginTop: 10, minHeight: 56, borderRadius: 24, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 16 }}>Closed teams</Text>
                <Text style={{ color: c.muted, fontFamily: font.semibold }}>{closed.length} {showClosed ? "▾" : "▸"}</Text>
              </Pressable>
              {showClosed && (
                <View style={{ opacity: 0.75 }}>
                  <ListCard label="Closed teams">
                    {closed.map((t, i) => <TeamRow key={t.id} first={i === 0} team={t} players={counts.get(t.id) ?? 0} closed />)}
                  </ListCard>
                </View>
              )}
            </>
          )}
        </>
      )}
    </RefreshScreen>
  );
}

function TeamRow({ team: t, players, money, closed, first }: {
  team: { id: string; name: string; logo_url: string | null; role: "captain" | "treasurer" | "player" };
  players: number; money?: TeamMoney; closed?: boolean; first: boolean;
}) {
  return (
    <Row first={first} onPress={() => router.push(`/team/${t.id}`)}
      left={<TeamBadge name={t.name} logoUrl={t.logo_url} size={44} />}
      title={t.name}
      subtitle={
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <Text style={{ fontSize: 13 }}>{closed ? "Closed" : `${players} players`}</Text>
          {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
        </View>
      }
      right={!closed && money ? <TeamAmount owe={money.owe} owedToMe={money.owedToMe} holding={money.holding} /> : undefined} />
  );
}
