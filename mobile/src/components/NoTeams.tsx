import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { ChevronIcon } from "@/components/icons";
import { Button, Card, EmptyState, T } from "@/components/pavilion";
import { tap } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Something waiting for this person: how many, what, and where to deal with it (website `Notice`). */
export function Notice({ count, title, children, onPress, testID }: { count: number; title: string; children: string; onPress: () => void; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ marginBottom: 12, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ minWidth: 40, height: 40, paddingHorizontal: 8, borderRadius: 14, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 16 }}>{count}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.semibold, textTransform: "capitalize" }}>{title}</T>
          <T style={{ color: c.muted, fontSize: 14 }}>{children}</T>
        </View>
        <ChevronIcon size={18} color={c.muted} />
      </Card>
    </Pressable>
  );
}

/** Home and Teams before the first team (owner, 28 Dec 2026): the one button a new captain needs, and what a player waits for. */
export function NoTeams({ create, ask }: { create: boolean; ask: boolean }) {
  return (
    <EmptyState title="No teams yet">
      {"Playing for a team? It shows up here once your captain adds your number, or lets you in from a join link."}
      {create || ask ? <View style={{ marginTop: 20, alignSelf: "stretch" }}><Button title={ask ? "Start a Team" : "Start a New Team"} onPress={() => router.push("/team/new")} testID="no-teams-start" /></View> : null}
    </EmptyState>
  );
}

