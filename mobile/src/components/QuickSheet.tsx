import { Pressable, Text, View } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { ChevronIcon } from "./icons";
import { Sheet } from "./Sheet";

export interface QuickAction { label: string; onPress: () => void; testID?: string }

/**
 * Long-press quick actions (0.6.0, native touch): hold a match ticket or a team card and its usual next steps rise in a sheet,
 * so the common one is a long-press and a tap away. A normal tap still opens it as before.
 */
export function QuickSheet({ open, onClose, title, actions }: { open: boolean; onClose: () => void; title: string; actions: QuickAction[] }) {
  const c = useColors();
  return (
    <Sheet open={open} onClose={onClose} testID="quick-sheet">
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, paddingHorizontal: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line }}
        numberOfLines={2}>{title}</Text>
      <View style={{ marginTop: 4 }}>
        {actions.map((a) => (
          <Pressable key={a.label} accessibilityRole="button" testID={a.testID} onPress={() => { onClose(); a.onPress(); }}
            style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingHorizontal: 10,
              backgroundColor: pressed ? c.wash : "transparent" })}>
            <Text style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{a.label}</Text>
            <ChevronIcon size={18} color={c.muted} />
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
