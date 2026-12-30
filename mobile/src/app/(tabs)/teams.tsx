import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import { teamsListMoney, type SameName, type TeamMoney } from "@shared/teams";
import { Fold, Ground, GroundHead, GroundSheet, PhotoLabel, PhotoPill, PhotoTitle } from "@/components/ground";
import { HeaderBell } from "@/components/HeaderBell";
import { ChevronIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { NoTeams } from "@/components/NoTeams";
import { Card, Chip, Loading, PavilionScreen, SmallButton, T, TeamBadge } from "@/components/pavilion";
import { loadTeams } from "@/lib/data";
import { tap, thunk } from "@/lib/haptics";
import { keys } from "@/lib/query";
import { useScreenTiming } from "@/lib/speed";
import { QuickSheet } from "@/components/QuickSheet";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const ROLE: Record<string, string> = { captain: "Captain", treasurer: "Treasurer", player: "Player" };

/**
 * Teams (website src/app/teams/(tab)/page.tsx, Under Lights): the rope photo, "Your squads / Teams", Start a Team left of the bell;
 * the team that needs you most first, a card per team (what you owe with Pay, hold, or are owed), closed teams folded away.
 */
export default function Teams() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.teams, queryFn: loadTeams });
  useScreenTiming("/app/teams", !!q.data);
  const [closedOpen, setClosedOpen] = useState(false);
  const [search, setSearch] = useState("");
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Teams" eyebrow="Your squads" hero={false} rows={3} />;
  const { teams, counts, access, dues, myId, sameName } = q.data;
  const money = teamsListMoney(dues, teams, myId);
  const open = teams.filter((t) => !t.closed_at);
  const closed = teams.filter((t) => t.closed_at);
  // The team that needs you most comes first: the most owed, else the most held.
  const featured = [...open].sort((a, b) =>
    ((money.get(b.id)?.owe ?? 0) - (money.get(a.id)?.owe ?? 0)) || ((money.get(b.id)?.holding ?? 0) - (money.get(a.id)?.holding ?? 0)))[0];
  const fm = featured ? money.get(featured.id) : undefined;
  const showFeatured = !!featured && !!fm && (fm.owe > 0 || fm.holding > 0);
  const rest = showFeatured ? open.filter((t) => t.id !== featured.id) : open;
  // A search box once someone is in more than 5 teams; it looks in the name and, for teams sharing a name, the captain.
  const query = search.trim().toLowerCase();
  const shown = query ? rest.filter((t) => `${t.name} ${sameName.get(t.id)?.text ?? ""}`.toLowerCase().includes(query)) : rest;
  const card = (t: (typeof teams)[number]) => (
    <TeamCard key={t.id} team={t} sameName={sameName.get(t.id)} players={counts.get(t.id) ?? 0} money={money.get(t.id)} closed={!!t.closed_at} />
  );

  return (
    <PavilionScreen flush testID="teams-screen" onRefresh={() => q.refetch()} skyHeight={0}>
      <Ground photo="rope" height={92.31} room={80} top={
        <GroundHead space={[81, 148]} bell={<HeaderBell />}
          // Left of the bell (owner, 28 Dec 2026). With no teams yet, the button is in the empty box instead.
          lead={teams.length > 0 && (access.canCreateTeam || access.canAskForTeam)
            ? <PhotoPill title={access.canAskForTeam ? "Start a Team" : "Start a New Team"} icon={<PlusIcon size={18} color={c.ink} />}
                onPress={() => router.push("/team/new")} testID="new-team" />
            : undefined}>
          <View style={{ paddingTop: 14 }}>
            <PhotoLabel>Your squads</PhotoLabel>
            <PhotoTitle>Teams</PhotoTitle>
          </View>
        </GroundHead>
      }>
        <GroundSheet>
          {teams.length === 0 && <NoTeams create={access.canCreateTeam} ask={access.canAskForTeam} />}
          {showFeatured && featured ? <View style={{ marginBottom: 12 }} testID="featured-team">{card(featured)}</View> : null}
          {rest.length > 0 && open.length > 5 && (
            <View style={{ marginBottom: 12, minHeight: 50, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.field,
              flexDirection: "row", alignItems: "center", paddingLeft: 16, gap: 8 }}>
              <SearchIcon size={18} color={c.muted} />
              <TextInput value={search} onChangeText={setSearch} placeholder="Search teams" placeholderTextColor={c.muted + "b3"} accessibilityLabel="Search teams"
                returnKeyType="search" testID="team-search" style={{ flex: 1, minHeight: 48, color: c.ink, fontFamily: font.regular, fontSize: 16, paddingRight: 16 }} />
            </View>
          )}
          {query && shown.length === 0
            ? <T style={{ color: c.muted, fontSize: 14, textAlign: "center", paddingVertical: 24 }}>No team called “{search.trim()}”.</T>
            : <View style={{ gap: 12 }}>{shown.map(card)}</View>}
          {closed.length > 0 && (
            <Card style={{ marginTop: 24, overflow: "hidden" }}>
              <Fold title="Closed Teams" hint={`${closed.length} closed`} open={closedOpen} onToggle={() => setClosedOpen((v) => !v)} testID="closed-teams">
                <View style={{ gap: 12 }}>{closed.map(card)}</View>
              </Fold>
            </Card>
          )}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** One team: badge, name, players and your role; under a line, what you owe (with Pay), hold (Payments), or are owed there. */
function TeamCard({ team: t, sameName, players, money, closed }: {
  team: { id: string; name: string; logo_url: string | null; role: string };
  sameName?: SameName; players: number; money?: TeamMoney; closed: boolean;
}) {
  const c = useColors();
  const [held, setHeld] = useState(false);
  const row = closed || !money ? null
    : money.owe > 0 ? { label: "You owe", amount: money.owe, path: `/team/${t.id}/pay`, action: "Pay" }
    : money.holding > 0 ? { label: "You hold", amount: money.holding, path: `/team/${t.id}/payments`, action: "Payments" }
    : money.owedToMe > 0 ? { label: "Owes you", amount: money.owedToMe, path: null, action: null }
    : null;
  return (
    <Card style={{ paddingHorizontal: 18 }} testID="team-card">
      {/* Hold for the team's next steps (0.6.0). */}
      <QuickSheet open={held} onClose={() => setHeld(false)} title={t.name} actions={[
        { label: "Open team", onPress: () => router.push(`/team/${t.id}`), testID: "quick-team" },
        ...(!closed && money && money.owe > 0 ? [{ label: `Pay ${formatRupees(money.owe)}`, onPress: () => router.push(`/team/${t.id}/pay`), testID: "quick-pay" }] : []),
        ...(t.role !== "player" ? [{ label: "Team payments", onPress: () => router.push(`/team/${t.id}/payments`), testID: "quick-payments" }] : []),
        { label: "Team profile", onPress: () => router.push(`/team/${t.id}/squad`), testID: "quick-squad" },
      ]} />
      <Pressable onPress={() => { tap(); router.push(`/team/${t.id}`); }} onLongPress={() => { thunk(); setHeld(true); }} delayLongPress={380}
        accessibilityActions={[{ name: "longpress", label: "More actions" }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "longpress") setHeld(true); }}
        accessibilityRole="button" accessibilityLabel={t.name}
        style={({ pressed }) => ({ minHeight: 80, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
        <TeamBadge name={t.name} size={48} logoUrl={t.logo_url} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.semibold }}>{t.name}</T>
          {sameName ? <T style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{sameName.text}</T> : null}
          <View style={{ marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <T style={{ color: c.muted, fontSize: 14 }}>{players} {players === 1 ? "Player" : "Players"}</T>
            <Chip tone="plain">{ROLE[t.role] ?? "Player"}</Chip>
          </View>
        </View>
        {/* The team's status when there's no money to show (owner, 9 Dec 2026): Active or Closed. */}
        {closed || !row ? <View>{closed ? <Chip>Closed</Chip> : <Chip tone="green">Active</Chip>}</View> : null}
        <ChevronIcon size={18} color={c.muted} />
      </Pressable>
      {row && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12, paddingBottom: 14 }}>
          <T style={{ color: c.muted }}>{row.label}{"  "}<T style={{ fontSize: 20, fontFamily: font.medium, color: c.ink, fontVariant: ["tabular-nums"] }}>{formatRupees(row.amount)}</T></T>
          {row.path && row.action ? (
            <SmallButton title={row.action} primary={row.action === "Pay"} accessibilityLabel={`${row.action}, ${t.name}`}
              onPress={() => router.push(row.path as never)} testID={row.action === "Pay" ? "featured-pay" : undefined} />
          ) : null}
        </View>
      )}
    </Card>
  );
}
