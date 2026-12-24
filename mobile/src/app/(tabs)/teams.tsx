import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ROLE_LABEL, teamsListMoney, type TeamMoney } from "@shared/teams";
import { HeaderBell } from "@/components/HeaderBell";
import { TeamAmount } from "@/components/TeamAmount";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import {
  Body, Chip, EmptyState, HeroAmount, HeroHeader, LabelMono, ListCard, Loading, ObsCard, PavilionScreen, Row, SkyPill, T, TeamBadge,
} from "@/components/pavilion";
import { loadTeams } from "@/lib/data";
import { keys } from "@/lib/query";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";

/** Teams (src/app/teams/page.tsx): the team that needs you most on the dark card, the rest below, closed teams folded away. */
export default function Teams() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.teams, queryFn: loadTeams });
  useScreenTiming("/app/teams", !!q.data);
  const [showClosed, setShowClosed] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Teams" eyebrow="Your squads" hero={false} rows={3} />;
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
    <PavilionScreen testID="teams-screen" onRefresh={() => q.refetch()}>
      <HeroHeader eyebrow="Your squads" title="Teams" tall={showFeatured} bell={<HeaderBell />}
        right={access.canCreateTeam ? <SkyPill title="New team" icon={<PlusIcon size={18} color={c.ink} />} onPress={() => router.push("/team/new")} testID="new-team" /> : undefined} />
      <Body>
        {teams.length === 0 ? (
          <EmptyState title="No teams yet">
            {access.canCreateTeam ? "Create your team, or ask your captain to add your number." : "Your team shows up here once your captain adds your number."}
          </EmptyState>
        ) : (
          <>
            {showFeatured && featured && fm && (
              <Pressable onPress={() => router.push(`/team/${featured.id}`)} accessibilityRole="button" testID="featured-team">
                <ObsCard>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <TeamBadge name={featured.name} logoUrl={featured.logo_url} size={52} />
                    <View style={{ flex: 1 }}>
                      <T numberOfLines={1} style={{ color: obs.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.3 }}>{featured.name}</T>
                      <T style={{ color: obs.muted, fontSize: 15 }}>{ROLE_LABEL[featured.role]} | {counts.get(featured.id) ?? 0} players</T>
                    </View>
                    <ChevronIcon size={18} color={obs.muted} />
                  </View>
                  <LabelMono color={obs.muted} style={{ marginTop: 22 }}>{fm.owe > 0 ? "You owe" : "Team money you hold"}</LabelMono>
                  <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 8 }}>
                    <HeroAmount paise={fm.owe > 0 ? fm.owe : fm.holding} size={44} color={obs.ink} />
                    {fm.owe > 0 && (
                      <Pressable onPress={() => router.push(`/team/${featured.id}/pay`)} accessibilityRole="button" testID="featured-pay"
                        style={{ height: 34, paddingHorizontal: 13, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", justifyContent: "center" }}>
                        <Text style={{ color: "#fff", fontFamily: font.semibold, fontSize: 14 }}>Pay now</Text>
                      </Pressable>
                    )}
                  </View>
                </ObsCard>
              </Pressable>
            )}
            {rest.length > 0 && (
              <ListCard label="Teams" style={{ marginTop: showFeatured ? 18 : 0 }}>
                {rest.map((t, i) => <TeamRow key={t.id} first={i === 0} team={t} players={counts.get(t.id) ?? 0} money={money.get(t.id)} />)}
              </ListCard>
            )}
            {closed.length > 0 && (
              <>
                <Pressable onPress={() => setShowClosed((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showClosed }} testID="closed-teams"
                  style={{ marginTop: 14, minHeight: 56, borderRadius: 24, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 16 }}>Closed teams</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ color: c.muted, fontFamily: font.semibold }}>{closed.length}</Text>
                    <View style={{ transform: [{ rotate: showClosed ? "90deg" : "0deg" }] }}><ChevronIcon size={16} color={c.muted} /></View>
                  </View>
                </Pressable>
                {showClosed && (
                  <View style={{ opacity: 0.75, marginTop: 10 }}>
                    <ListCard label="Closed teams">
                      {closed.map((t, i) => <TeamRow key={t.id} first={i === 0} team={t} players={counts.get(t.id) ?? 0} closed />)}
                    </ListCard>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </Body>
    </PavilionScreen>
  );
}

function TeamRow({ team: t, players, money, closed, first }: {
  team: { id: string; name: string; logo_url: string | null; role: "captain" | "treasurer" | "player" };
  players: number; money?: TeamMoney; closed?: boolean; first: boolean;
}) {
  const c = useColors();
  return (
    <Row first={first} onPress={() => router.push(`/team/${t.id}`)}
      left={<TeamBadge name={t.name} logoUrl={t.logo_url} size={48} />}
      title={t.name}
      subtitle={
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
          <T style={{ color: c.muted, fontSize: 15 }}>{closed ? "Closed" : `${players} players`}</T>
          {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
        </View>
      }
      // Money first when there is some; otherwise the team's status: Active or Closed (W5).
      right={closed ? <Chip>Closed</Chip> : <TeamAmount owe={money?.owe ?? 0} owedToMe={money?.owedToMe ?? 0} holding={money?.holding ?? 0} />} />
  );
}
