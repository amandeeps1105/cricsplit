import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { longDate } from "@shared/format";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CalendarIcon, CheckIcon } from "./icons";
import { Avatar, Button, Card, Field, Hint, T } from "./pavilion";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };

/** A date as "Sat 28 Nov 2026", opening the phone's own calendar. Value is YYYY-MM-DD. */
export function DateField({ label, value, onChange, testID }: { label: string; value: string; onChange: (v: string) => void; testID?: string }) {
  const c = useColors();
  const [iosOpen, setIosOpen] = useState(false);
  if (Platform.OS === "web") {
    return <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" testID={testID} />;
  }
  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: fromIso(value), mode: "date", onChange: (e, d) => { if (e.type === "set" && d) onChange(iso(d)); } });
    } else setIosOpen((v) => !v);
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{label}</Text>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${longDate(value)}. Change`} testID={testID}
        style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T style={{ flex: 1, fontFamily: font.medium, fontSize: 16 }}>{longDate(value)}</T>
        <CalendarIcon size={19} color={c.muted} />
      </Pressable>
      {iosOpen && Platform.OS === "ios" && (
        <DateTimePicker value={fromIso(value)} mode="date" display="inline" onChange={(_, d) => { if (d) onChange(iso(d)); }} />
      )}
    </View>
  );
}

/** Tap-to-tick list of who played (src/components/PlayerPicker.tsx). */
export function PlayerPicker({ players, picked, onChange, last }: {
  players: { id: string; name: string; avatar?: string | null }[];
  picked: Set<string>;
  onChange: (next: Set<string>) => void;
  /** The team's latest match, to tick the same players in one tap. */
  last?: { ids: string[]; label: string };
}) {
  const c = useColors();
  const all = picked.size === players.length;
  const sameAsLast = !!last && picked.size === last.ids.length && last.ids.every((id) => picked.has(id));
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
    <View testID="player-picker">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <T style={{ fontFamily: font.semibold, fontSize: 14 }}>Who played? <Text style={{ color: c.pitch, fontSize: 18, fontFamily: font.semibold }}>{picked.size}</Text></T>
        <Pressable onPress={() => onChange(all ? new Set() : new Set(players.map((p) => p.id)))} accessibilityRole="button" hitSlop={8} testID="select-all">
          <Text style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{all ? "Clear all" : "Select all"}</Text>
        </Pressable>
      </View>
      {last && (
        <Pressable onPress={() => onChange(new Set(last.ids))} accessibilityRole="button" accessibilityState={{ selected: sameAsLast }} testID="same-as-last"
          style={{ marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 16, borderWidth: 1,
            borderColor: sameAsLast ? c.pitch + "66" : c.line, backgroundColor: sameAsLast ? c.turf : c.card, paddingHorizontal: 14, paddingVertical: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: sameAsLast ? c.pitch : c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>Same as last match</Text>
            <T style={{ color: c.muted, fontSize: 12 }}>{last.ids.length} players, {last.label}</T>
          </View>
          {sameAsLast ? <CheckIcon size={16} strokeWidth={3} color={c.pitch} /> : <Text style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 12 }}>Use</Text>}
        </Pressable>
      )}
      <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
        {players.map((p, i) => {
          const on = picked.has(p.id);
          return (
            <Pressable key={p.id} onPress={() => toggle(p.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={p.name}
              testID={`pick-${p.id}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: on ? c.turf : "transparent",
                borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <Avatar name={p.name} src={p.avatar} size={36} />
              <T numberOfLines={1} style={{ flex: 1, fontFamily: font.medium, fontSize: 16 }}>{p.name}</T>
              <View style={on ? { width: 24, height: 24, borderRadius: 12, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }
                : { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: c.line }}>
                {on ? <CheckIcon size={14} strokeWidth={3} color={c.ctaInk} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Shown instead of the new-match form while the admin has matches switched off (PausedNotice.tsx). */
export function MatchesPaused({ onBack }: { onBack: () => void }) {
  return (
    <Card style={{ padding: 20, alignItems: "center", gap: 8 }}>
      <T style={{ fontFamily: font.semibold, fontSize: 18, textAlign: "center" }}>New matches are paused for now</T>
      <Hint style={{ textAlign: "center" }}>CricSplit is being tested with one team before it opens to everyone. Adding matches opens soon.</Hint>
      <View style={{ alignSelf: "stretch", marginTop: 8 }}><Button variant="ghost" title="Back" onPress={onBack} /></View>
    </Card>
  );
}
