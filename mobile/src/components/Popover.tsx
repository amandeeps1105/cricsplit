import { useState } from "react";
import { type GestureResponderEvent, Modal, Pressable, ScrollView, type StyleProp, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { placeNote } from "@shared/place-note";
import { useColors } from "@/theme/colors";

/** What was tapped, in the screen's own coordinates. */
export interface Anchor { x: number; y: number; size: number }

/** The round button (`size` px) that was just pressed. */
export function anchorOf(e: GestureResponderEvent, size: number): Anchor {
  const { pageX = 0, pageY = 0, locationX = 0, locationY = 0 } = e.nativeEvent ?? {};
  return { x: pageX - locationX, y: pageY - locationY, size };
}

/**
 * A small box by the thing that was tapped (ⓘ tips, the ⋮ menu, the Verified tick). It measures itself first, unseen, then opens where all
 * of it shows: under the button, else above it, else moved over it (owner, 30 Dec 2026: a tip low on the screen was cut off). It keeps
 * clear of the phone's own bars. Tap anywhere else to close.
 */
export function Popover({ at, onClose, width, align = "left", closeLabel = "Close", role, label, testID, style, children }: {
  at: Anchor | null; onClose: () => void; width: number;
  /** Which edge of the box lines up with the button. */
  align?: "left" | "right";
  closeLabel?: string; role: "text" | "menu"; label?: string; testID?: string; style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  return (
    <Modal visible={!!at} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {at ? <Box {...{ at, onClose, width, align, closeLabel, role, label, testID, style, children }} /> : null}
    </Modal>
  );
}

function Box({ at, onClose, width, align, closeLabel, role, label, testID, style, children }: {
  at: Anchor; onClose: () => void; width: number; align: "left" | "right"; closeLabel: string; role: "text" | "menu"; label?: string; testID?: string;
  style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  const c = useColors();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(win.height);
  const [height, setHeight] = useState(0);
  const spot = placeNote({ anchorTop: at.y, anchorBottom: at.y + at.size, height, top: insets.top + 12, bottom: full - insets.bottom - 12 });
  const wanted = align === "left" ? at.x - 12 : at.x + at.size - width;
  const left = Math.min(Math.max(16, wanted), win.width - 16 - width);
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setFull(e.nativeEvent.layout.height)}>
      <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} accessibilityLabel={closeLabel} />
      <View testID={testID} accessibilityRole={role} accessibilityLabel={label}
        style={[{ position: "absolute", left, top: spot.top, width, maxHeight: spot.maxHeight, opacity: height ? 1 : 0, borderRadius: 16, borderWidth: 1, borderColor: c.line,
          backgroundColor: c.card, boxShadow: "0px 12px 28px -8px rgba(16,24,40,0.45)" }, style]}>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
          {/* A tap on the note itself closes it too, as before; a menu's own rows take their taps first. */}
          <View onLayout={(e) => setHeight(e.nativeEvent.layout.height + 2)}>
            {role === "text" ? <Pressable onPress={onClose} accessible={false}>{children}</Pressable> : children}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
