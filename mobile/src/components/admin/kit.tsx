import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { LabelMono, T } from "../pavilion";
import { Press } from "@/components/Press";

/** Shared pieces for the admin screens (src/app/admin/kit.tsx). */

export function StatCard({ label, value, sub, tone = "default", onPress }: {
  label: string; value: string; sub?: string; tone?: "default" | "owe" | "gold"; onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ width: "48.6%", borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.wash : c.card, paddingHorizontal: 16, paddingVertical: 16,
        shadowColor: "#101828", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 1 })}>
      <LabelMono style={{ fontSize: 10 }}>{label}</LabelMono>
      <Text numberOfLines={1} style={{ marginTop: 8, color: tone === "owe" ? c.owe : tone === "gold" ? c.goldInk : c.ink, fontFamily: font.light, fontSize: 32, letterSpacing: -1 }}>{value}</Text>
      {sub ? <T style={{ marginTop: 6, color: c.muted, fontSize: 12 }}>{sub}</T> : null}
    </Pressable>
  );
}

/** A row of filter pills; the selected one is filled. Scrolls sideways. */
export function FilterPills({ label, options, active, onChange }: {
  label: string; options: { value: string; label: string; count?: number }[]; active: string; onChange: (v: string) => void;
}) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} style={{ marginHorizontal: -16 }}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
      {options.map((o) => {
        const on = o.value === active;
        return (
          <Press key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : c.card, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>
              {o.label}{o.count !== undefined ? <Text style={{ opacity: on ? 0.75 : 1, color: on ? c.ctaInk : c.muted }}>  {o.count}</Text> : null}
            </Text>
          </Press>
        );
      })}
    </ScrollView>
  );
}

/** Search box with a Search button. */
export function SearchBox({ value, placeholder, onSearch }: { value: string; placeholder: string; onSearch: (q: string) => void }) {
  const c = useColors();
  const [q, setQ] = useState(value);
  return (
    <View accessibilityRole="search" style={{ flexDirection: "row", gap: 8 }}>
      <TextInput value={q} onChangeText={setQ} placeholder={placeholder} accessibilityLabel={placeholder} returnKeyType="search" onSubmitEditing={() => onSearch(q.trim())}
        placeholderTextColor={c.muted + "99"} autoCapitalize="none" testID="admin-search"
        style={{ flex: 1, minHeight: 46, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, fontSize: 16, fontFamily: font.medium, color: c.ink }} />
      <Press onPress={() => onSearch(q.trim())} accessibilityRole="button"
        style={{ borderRadius: 999, backgroundColor: c.cta, paddingHorizontal: 20, justifyContent: "center" }}>
        <Text style={{ color: c.ctaInk, fontFamily: font.semibold, fontSize: 14 }}>Search</Text>
      </Press>
    </View>
  );
}

/** "1–30 of 120" with Previous / Next. */
export function Pager({ total, page, perPage, onPage }: { total: number; page: number; perPage: number; onPage: (p: number) => void }) {
  const c = useColors();
  if (total <= perPage && page === 1) return total ? <T style={{ marginTop: 12, textAlign: "center", color: c.muted, fontSize: 12 }}>{total} in total</T> : null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  const btn = (label: string, p: number) => (
    <Press onPress={() => onPage(p)} accessibilityRole="button"
      style={{ minHeight: 40, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 16, justifyContent: "center" }}>
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14 }}>{label}</Text>
    </Press>
  );
  return (
    <View accessibilityLabel="Pages" style={{ marginTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      {page > 1 ? btn("Previous", page - 1) : <View />}
      <T style={{ color: c.muted, fontSize: 14 }}>{from}–{to} of {total}</T>
      {to < total ? btn("Next", page + 1) : <View />}
    </View>
  );
}

/** A removable gold pill: "Office XI ×" (show every team again). */
export function TeamFilter({ name, onClear }: { name: string; onClear: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onClear} accessibilityRole="button" accessibilityLabel={`Show every team, not just ${name}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, backgroundColor: c.goldSoft, paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14 }}>{name}</Text>
      <Text style={{ color: c.goldInk, fontSize: 16 }}>×</Text>
    </Press>
  );
}
