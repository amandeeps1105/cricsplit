import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CheckIcon, ChevronIcon } from "@/components/icons";
import { Card, T } from "@/components/pavilion";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "./Press";

/** A new captain's first steps (website `SetupChecklist`): ticks itself off and goes once the first match is finalized; "Hide" on this phone. */
export function SetupChecklist({ teamId, players, matches, hasCosts, finalized, draftId }: {
  teamId: string; players: number; matches: number; hasCosts: boolean; finalized: boolean; draftId: string | null;
}) {
  const c = useColors();
  const steps = [
    { done: players > 1, label: "Add your players", hint: "By mobile number, or share one join link in your WhatsApp group.", path: `/team/${teamId}/squad` },
    { done: matches > 0, label: "Create a match", hint: "Who played, the opponent and the date.", path: `/team/${teamId}/match/new` },
    { done: hasCosts, label: "Add the costs", hint: "Ground, balls, food: who paid and who shares.", path: draftId ? `/match/${draftId}` : null },
    { done: finalized, label: "Finalize the match", hint: "Players see what they owe and can pay.", path: draftId ? `/match/${draftId}` : null },
  ];
  const key = `cs-setup-hidden-${teamId}`;
  const [show, setShow] = useState(false);
  useEffect(() => { AsyncStorage.getItem(key).then((v) => setShow(!v)).catch(() => setShow(true)); }, [key]);
  if (!show || steps.every((s) => s.done)) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <Card style={{ marginBottom: 12, padding: 16 }} testID="setup-checklist">
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 18 }}>Get your team going</Text>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>{steps.filter((s) => s.done).length} of {steps.length}</T>
          <Press onPress={() => { void AsyncStorage.setItem(key, "1").catch(() => {}); setShow(false); }} accessibilityRole="button" hitSlop={8}>
            <T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold }}>Hide</T>
          </Press>
        </View>
      </View>
      <View style={{ marginTop: 12, gap: 4 }}>
        {steps.map((s, i) => {
          const body = (
            <>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center",
                backgroundColor: s.done ? c.pitch : "transparent", borderWidth: s.done ? 0 : 2, borderColor: i === next ? c.pitch : c.line }}>
                {s.done ? <CheckIcon size={13} strokeWidth={3} color={c.card} /> : <Text style={{ color: i === next ? c.pitch : c.muted, fontFamily: font.bold, fontSize: 12 }}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T style={{ fontSize: 14, fontFamily: font.semibold, color: s.done ? c.muted : c.ink, textDecorationLine: s.done ? "line-through" : "none" }}>{s.label}</T>
                {!s.done && i === next ? <T style={{ fontSize: 12, color: c.muted }}>{s.hint}</T> : null}
              </View>
              {!s.done && s.path ? <ChevronIcon size={16} color={c.muted} /> : null}
            </>
          );
          const row = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16 };
          return !s.done && s.path
            ? <Pressable key={s.label} onPress={() => router.push(s.path as never)} accessibilityRole="button" style={({ pressed }) => [row, { backgroundColor: pressed ? c.wash : "transparent" }]}>{body}</Pressable>
            : <View key={s.label} style={row}>{body}</View>;
        })}
      </View>
    </Card>
  );
}
