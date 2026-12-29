import { PhotoPage } from "@/components/ground";
import { useQuery } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { Pressable } from "react-native";
import { ChevronIcon } from "@/components/icons";
import { MatchesPaused } from "@/components/match-kit";
import { Card, EmptyState, Loading, PavilionScreen, T, TeamBadge } from "@/components/pavilion";
import { loadNewMatchChooser } from "@/lib/data";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** The round "+" (src/app/new/page.tsx): straight to a new match, or pick the team first. */
export default function NewMatchChooser() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.chooser, queryFn: loadNewMatchChooser });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const { managed, access } = q.data;
  if (access.canCreateMatch && managed.length === 1) return <Redirect href={`/team/${managed[0].id}/match/new`} />;
  return (
    <PavilionScreen tabBar="none" testID="new-chooser" skyHeight={0}>
      <PhotoPage photo="coin" back backTo="/home" label="New Match" title={access.canCreateMatch ? "Which Team Played?" : "New Match"}>
        {!access.canCreateMatch ? <MatchesPaused onBack={() => router.back()} />
          : managed.length === 0 ? (
            <EmptyState title="You don't run a team yet">
              {access.canCreateTeam ? "Create a team to start adding matches." : "Only captains can add matches."}
            </EmptyState>
          ) : (
            <Card style={{ paddingHorizontal: 18 }}>
              {managed.map((t, i) => (
                <Pressable key={t.id} onPress={() => router.replace(`/team/${t.id}/match/new`)} accessibilityRole="button"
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
