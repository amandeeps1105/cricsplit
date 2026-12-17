import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { Redirect, router } from "expo-router";
import { Pressable, View } from "react-native";
import { ChevronIcon } from "@/components/icons";
import { MatchesPaused } from "@/components/match-kit";
import { Body, EmptyState, HeroHeader, Loading, PavilionScreen, T, TeamBadge } from "@/components/pavilion";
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
    <PavilionScreen tabBar="none" testID="new-chooser">
      <HeroHeader bell={<HeaderBell />} back eyebrow="New match" title={access.canCreateMatch ? "Which team played?" : "New match"} tall={false} />
      <Body>
        {!access.canCreateMatch ? <MatchesPaused onBack={() => router.back()} />
          : managed.length === 0 ? (
            <EmptyState title="You don't run a team yet">
              {access.canCreateTeam ? "Create a team to start adding matches." : "Only captains can add matches."}
            </EmptyState>
          ) : (
            <View style={{ gap: 10 }}>
              {managed.map((t) => (
                <Pressable key={t.id} onPress={() => router.replace(`/team/${t.id}/match/new`)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: c.line,
                    backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 14, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
                  <TeamBadge name={t.name} logoUrl={t.logo_url} size={42} />
                  <T style={{ flex: 1, fontFamily: font.semibold, fontSize: 16 }}>{t.name}</T>
                  <ChevronIcon size={18} color={c.muted} />
                </Pressable>
              ))}
            </View>
          )}
      </Body>
    </PavilionScreen>
  );
}
