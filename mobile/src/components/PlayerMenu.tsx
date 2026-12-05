import { useState } from "react";
import { type GestureResponderEvent, Modal, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CheckIcon, MoreIcon } from "./icons";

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
  const [at, setAt] = useState<{ right: number; top: number } | null>(null);
  if (items.length === 0) return null;

  function open(e: GestureResponderEvent) {
    const { pageX = 0, pageY = 0, locationX = 0, locationY = 0 } = e.nativeEvent ?? {};
    const x = pageX - locationX, y = pageY - locationY;
    setAt({ right: Math.max(16, width - (x + 40)), top: y + 42 });
  }
  const pick = (item: MenuItem) => {
    setAt(null);
    item.onPress();
  };

  return (
    <>
      <Pressable onPress={(e) => (at ? setAt(null) : open(e))} accessibilityRole="button" accessibilityLabel={`More options for ${name}`}
        accessibilityState={{ expanded: !!at }} hitSlop={4} testID="player-menu"
        style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <MoreIcon size={22} color={c.muted} />
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1 }} onPress={() => setAt(null)} accessibilityLabel="Close menu">
          {at && (
            <View accessibilityRole="menu" accessibilityLabel={`Options for ${name}`} testID="player-menu-panel"
              style={{ position: "absolute", right: at.right, top: at.top, width: Math.min(256, width - 48), borderRadius: 16, borderWidth: 1,
                borderColor: c.line, backgroundColor: c.card, padding: 6, gap: 2,
                shadowColor: "#101828", shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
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
          )}
        </Pressable>
      </Modal>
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
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const boxW = Math.min(240, width - 32);
  function open(e: GestureResponderEvent) {
    const { pageX = 0, pageY = 0, locationX = 0, locationY = 0 } = e.nativeEvent ?? {};
    const x = pageX - locationX, y = pageY - locationY;
    setAt({ x: Math.min(Math.max(16, x - 12), width - 16 - boxW), y: y + 28 });
  }
  return (
    <>
      <Pressable onPress={(e) => (at ? setAt(null) : open(e))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Verified"
        accessibilityState={{ expanded: !!at }} testID="verified"
        style={({ pressed }) => ({ marginLeft: 4, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.pitch, alignItems: "center", justifyContent: "center" }}>
          <CheckIcon size={12} strokeWidth={3.2} color="#ffffff" />
        </View>
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1 }} onPress={() => setAt(null)} accessibilityLabel="Close">
          {at && (
            <View accessibilityRole="text" testID="verified-note" style={{ position: "absolute", left: at.x, top: at.y, width: boxW,
              borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 12, paddingVertical: 8,
              shadowColor: "#101828", shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
              <Text style={{ color: c.ink, fontFamily: font.regular, fontSize: 12 }}>
                <Text style={{ fontFamily: font.semibold }}>Verified:</Text> has logged in with his WhatsApp number.
              </Text>
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}
