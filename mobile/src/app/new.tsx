import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Pressable } from "react-native";
import { PhotoPage } from "@/components/ground";
import { ChevronIcon } from "@/components/icons";
import { MatchesPaused } from "@/components/match-kit";
import { Card, EmptyState, Loading, PavilionScreen, T, TeamBadge } from "@/components/pavilion";
import { loadNewMatchChooser } from "@/lib/data";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

type Team = { id: string; name: string; logo_url: string | null };

/**
 * The "+" menu's next step (website src/app/new/page.tsx): straight there with one team, or pick the team first.
 * `do=repeat`: Repeat last match. `do=ask`: Ask who's playing (`team`: for this one). Only teams where he can do it are listed.
 */
export default function NewMatchChooser() {
  const { do: what, team: only } = useLocalSearchParams<{ do?: string; team?: string }>();
  const q = useQuery({ queryKey: keys.chooser, queryFn: loadNewMatchChooser });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const { managed, access } = q.data;

  if (what === "ask") {
    const mine = access.availabilityOpen ? managed.filter((t) => t.role === "captain" && (!only || t.id === only)) : [];
    const free = mine.filter((t) => t.asking < 3);
    if (mine.length === 1 && free.length === 1) return <Redirect href={`/team/${free[0].id}/playing/new` as never} />;
    return (
      <Choose title={free.length > 0 ? "Which Team Are You Asking?" : "Ask Who's Playing"} teams={free} to={(id) => `/team/${id}/playing/new`}>
        {mine.length > 0
          ? <EmptyState title="You've asked about 3 matches">That&apos;s the most at a time. Open one from Home and call it off, or wait until it&apos;s played.</EmptyState>
          : <EmptyState title="Nothing to ask here">Only a team&apos;s captain can ask who&apos;s playing.</EmptyState>}
      </Choose>
    );
  }

  if (!access.canCreateMatch) {
    return (
      <PavilionScreen flush tabBar="none" testID="new-chooser" skyHeight={0}>
        <PhotoPage photo="coin" back backTo="/home" title="New Match"><MatchesPaused onBack={() => router.back()} /></PhotoPage>
      </PavilionScreen>
    );
  }

  if (what === "repeat") {
    const teams = managed.filter((t) => t.played);
    if (managed.length === 1 && teams.length === 1) return <Redirect href={`/team/${teams[0].id}/match/new?repeat=1`} />;
    return (
      <Choose title={teams.length > 0 ? "Repeat Which Team's Last Match?" : "Repeat Last Match"} teams={teams} to={(id) => `/team/${id}/match/new?repeat=1`}>
        <EmptyState title="No match to repeat yet">Add your first match and you can repeat it next time.</EmptyState>
      </Choose>
    );
  }

  if (managed.length === 1) return <Redirect href={`/team/${managed[0].id}/match/new`} />;
  return (
    <Choose title="Which Team Played?" teams={managed} to={(id) => `/team/${id}/match/new`}>
      <EmptyState title="You don't run a team yet">
        {access.canCreateTeam ? "Create a team to start adding matches." : access.canAskForTeam ? "Ask to start a team to add matches." : "Only captains can add matches."}
      </EmptyState>
    </Choose>
  );
}

/** The team list, or `children` when there is none. */
function Choose({ title, teams, to, children }: { title: string; teams: Team[]; to: (id: string) => string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <PavilionScreen flush tabBar="none" testID="new-chooser" skyHeight={0}>
      <PhotoPage photo="coin" back backTo="/home" label="New Match" title={title}>
        {teams.length === 0 ? children : (
          <Card style={{ paddingHorizontal: 18 }}>
            {teams.map((t, i) => (
              <Pressable key={t.id} onPress={() => router.replace(to(t.id) as never)} accessibilityRole="button" testID={`choose-${t.id}`}
                style={({ pressed }) => ({ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1,
                  borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
                <TeamBadge name={t.name} logoUrl={t.logo_url} size={46} />
                <T style={{ flex: 1, fontFamily: font.semibold }}>{t.name}</T>
                <ChevronIcon size={18} color={c.muted} />
              </Pressable>
            ))}
          </Card>
        )}
      </PhotoPage>
    </PavilionScreen>
  );
}
