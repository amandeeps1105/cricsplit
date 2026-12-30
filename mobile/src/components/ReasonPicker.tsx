import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { SOMETHING_ELSE } from "@shared/waiver-reasons";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "./Press";

/**
 * A reason for waiving, reducing or undoing a fee: tap a quick pick, or "Something else…" to type one
 * (the website's src/components/ReasonPicker.tsx; picks and rules in shared/waiver-reasons.ts).
 */
export function ReasonPicker({ picks, value, onChange, label, optional = false }: {
  picks: readonly string[];
  value: string;
  onChange: (reason: string) => void;
  /** For screen readers, e.g. "Reason for Rahul". */
  label: string;
  optional?: boolean;
}) {
  const c = useColors();
  const [other, setOther] = useState(value !== "" && !picks.includes(value));
  const chip = (t: string, on: boolean, press: () => void) => (
    <Press key={t} onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label}: ${t}`}
      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.wash : c.card }}>
      <Text style={{ color: c.ink, fontFamily: on ? font.semibold : font.medium, fontSize: 13 }}>{t}</Text>
    </Press>
  );
  return (
    <View style={{ width: "100%", gap: 8 }}>
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12 }}>{optional ? "Reason (optional)" : "Reason"}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {picks.map((p) => chip(p, !other && value === p, () => { setOther(false); onChange(value === p && optional ? "" : p); }))}
        {chip(SOMETHING_ELSE, other, () => { setOther(true); onChange(""); })}
      </View>
      {other && (
        <TextInput value={value} onChangeText={onChange} maxLength={100} autoFocus placeholder="Type the reason" placeholderTextColor={c.muted}
          accessibilityLabel={`${label} (typed)`}
          style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, color: c.ink, fontFamily: font.medium, fontSize: 14 }} />
      )}
    </View>
  );
}
