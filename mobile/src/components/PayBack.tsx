import { createContext, useContext, useState } from "react";
import { View } from "react-native";
import type { PayBackLine } from "@shared/pay-back";
import { PaidIcon, ReviewIcon } from "@/components/icons";
import { T } from "@/components/pavilion";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "./Press";

/**
 * A player who paid upfront (website `PayBack`, APP-ROUND 41): the row shows only a sign ("Paid Back", or "To get ₹30"); the details
 * stand under the row, open at first, and a tap on the sign closes or opens them. The sign and the details share the open state here.
 */
const Open = createContext<{ open: boolean; toggle: () => void } | null>(null);

export function PayBackRow({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return <Open.Provider value={{ open, toggle: () => setOpen((o) => !o) }}>{children}</Open.Provider>;
}

export function PayBackSign({ label, done, who }: { label: string; done: boolean; who: string }) {
  const c = useColors();
  const row = useContext(Open)!;
  const color = done ? c.pitch : c.goldInk;
  return (
    <Press onPress={row.toggle} accessibilityRole="button" accessibilityState={{ expanded: row.open }} accessibilityLabel={`${label}. Details for ${who}`}
      hitSlop={12} testID="pay-back-sign" style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
      {done ? <PaidIcon size={18} color={color} /> : <ReviewIcon size={18} color={color} />}
      <T style={{ color, fontSize: 14, fontVariant: ["tabular-nums"] }}>{label}</T>
    </Press>
  );
}

export function PayBackDetails({ lines, note }: { lines: PayBackLine[]; note: string | null }) {
  const c = useColors();
  const row = useContext(Open)!;
  if (!row.open) return null;
  return (
    <View style={{ width: "100%", marginTop: 8, borderRadius: 16, backgroundColor: c.wash, paddingHorizontal: 16, paddingVertical: 10 }} testID="pay-back-details">
      {lines.map((l, i) => (
        <View key={i} style={{ paddingVertical: 4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 16 }}>
            <T style={{ color: c.muted, fontSize: 15 }}>{l.label}</T>
            <T style={{ flex: 1, minWidth: 0, textAlign: "right", fontSize: 15, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{l.value}</T>
          </View>
          {l.sub ? <T style={{ textAlign: "right", color: c.muted, fontSize: 14 }}>{l.sub}</T> : null}
        </View>
      ))}
      {note ? <T style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8, marginTop: 4, color: c.muted, fontSize: 14 }}>{note}</T> : null}
    </View>
  );
}
