import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { MoreIcon } from "@/components/icons";
import { SkyButton, T } from "@/components/pavilion";
import { Sheet } from "@/components/Sheet";
import { tap } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

export interface MoreItem { label: string; onPress: () => void; testID?: string; icon?: React.ReactNode; /** Red: it can't be taken back (Delete Account). */ danger?: boolean }

/** The "…" at the top of a screen: its less-used links, in a sheet from the bottom (website `MoreMenu`). Tapping a link closes it. */
export function MoreMenu({ title, badge, line, items, testID = "more-menu" }: {
  title: string; badge?: React.ReactNode; line?: string; items: MoreItem[]; testID?: string;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SkyButton label="More" onPress={() => setOpen(true)} testID={testID}><MoreIcon size={22} color={c.ink} /></SkyButton>
      <Sheet open={open} onClose={() => setOpen(false)} testID={`${testID}-sheet`}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 6, paddingBottom: 16, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: c.line }}>
          {badge}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 25, lineHeight: 29, letterSpacing: -0.75 }}>{title}</Text>
            {line ? <T style={{ color: c.muted, fontSize: 15, marginTop: 2 }}>{line}</T> : null}
          </View>
        </View>
        {items.map((it, i) => (
          <Pressable key={it.label} accessibilityRole="button" testID={it.testID}
            onPress={() => { tap(); setOpen(false); it.onPress(); }}
            style={({ pressed }) => ({ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 6, paddingVertical: 8, opacity: pressed ? 0.7 : 1,
              borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
            {it.icon}
            <T style={{ flexShrink: 1, fontFamily: font.semibold, textTransform: "capitalize", color: it.danger ? c.owe : c.ink }}>{it.label}</T>
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}
