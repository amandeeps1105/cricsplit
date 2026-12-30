import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CheckIcon, MoreIcon } from "./icons";
import { type Anchor, anchorOf, Popover } from "./Popover";

export interface MenuItem {
  label: string;
  onPress: () => void;
  /** Red, after a line (Remove from team). */
  danger?: boolean;
  testID?: string;
  /** Greyed out, with `note` saying why and an optional `action` link (Make treasurer without a UPI ID). */
  disabled?: boolean;
  note?: string;
  action?: { label: string; onPress: () => void; testID?: string };
}

/**
 * The ⋮ on a player's card (RowMenu.tsx on the website): the captain's actions and Report. Opens just under
 * the ⋮; tapping elsewhere closes it, and so does picking an item (each change asks first, then saves).
 */
export function PlayerMenu({ name, items }: { name: string; items: MenuItem[] }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [at, setAt] = useState<Anchor | null>(null);
  if (items.length === 0) return null;

  const pick = (item: MenuItem) => {
    setAt(null);
    item.onPress();
  };

  return (
    <>
      <Pressable onPress={(e) => setAt(at ? null : anchorOf(e, 40))} accessibilityRole="button" accessibilityLabel={`More options for ${name}`}
        accessibilityState={{ expanded: !!at }} hitSlop={4} testID="player-menu"
        style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <MoreIcon size={22} color={c.muted} />
      </Pressable>
      <Popover at={at} onClose={() => setAt(null)} width={Math.min(256, width - 48)} align="right" closeLabel="Close menu" role="menu" label={`Options for ${name}`} testID="player-menu-panel">
            <View style={{ padding: 6, gap: 2 }}>
              {items.map((item) => (
                <View key={item.label}>
                  {item.danger && <View style={{ height: 1, backgroundColor: c.line, marginVertical: 4 }} />}
                  {item.disabled ? (
                    <View testID={item.testID} accessibilityState={{ disabled: true }} style={{ borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>{item.label}</Text>
                      {item.note ? <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 2 }}>{item.note}</Text> : null}
                      {item.action ? (
                        <Pressable onPress={() => { const a = item.action!; setAt(null); a.onPress(); }} accessibilityRole="link" testID={item.action.testID} hitSlop={6}
                          style={{ marginTop: 6, minHeight: 32, justifyContent: "center" }}>
                          <Text style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>{item.action.label}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <Pressable onPress={() => pick(item)} accessibilityRole="menuitem" testID={item.testID}
                      style={({ pressed }) => ({ minHeight: 44, borderRadius: 12, paddingHorizontal: 12, justifyContent: "center", backgroundColor: pressed ? c.wash : undefined })}>
                      <Text style={{ color: item.danger ? c.owe : c.ink, fontFamily: font.semibold, fontSize: 14 }}>{item.label}</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
      </Popover>
    </>
  );
}

/**
 * Verified (owner, 2 Dec 2026): a green circle with a white tick after the name of a player who has
 * logged in with his WhatsApp code. Nothing for players who haven't. Tap it to see what it means.
 */
export function VerifiedBadge() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [at, setAt] = useState<Anchor | null>(null);
  const boxW = Math.min(240, width - 32);
  return (
    <>
      <Pressable onPress={(e) => setAt(at ? null : anchorOf(e, 24))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Verified"
        accessibilityState={{ expanded: !!at }} testID="verified"
        style={({ pressed }) => ({ marginLeft: 4, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.pitch, alignItems: "center", justifyContent: "center" }}>
          <CheckIcon size={12} strokeWidth={3.2} color="#ffffff" />
        </View>
      </Pressable>
      <Popover at={at} onClose={() => setAt(null)} width={boxW} role="text" testID="verified-note">
        <View style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: c.ink, fontFamily: font.regular, fontSize: 12 }}>
                <Text style={{ fontFamily: font.semibold }}>Verified:</Text> has logged in with his WhatsApp number.
              </Text>
        </View>
      </Popover>
    </>
  );
}
