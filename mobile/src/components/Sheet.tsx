import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tap } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { TEXT_SCALE } from "./pavilion";

/**
 * A sheet that rises from the bottom of the screen (native touch, owner 29 Dec 2026; website `.sheet` dialogs): a handle at the
 * top, the page dimmed behind. Drag it down or flick it to close; a tap on the dimmed page closes it too. Instead of pop-ups in
 * the middle of the screen. No movement with "Reduce motion".
 */
export function Sheet({ open, onClose, title, children, testID, closeLabel = "Close" }: {
  open: boolean; onClose: () => void; title?: string; children: React.ReactNode; testID?: string;
  /** The button at the bottom; null for none. */
  closeLabel?: string | null;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [y] = useState(() => new Animated.Value(height));
  const [shown, setShown] = useState(open);
  const [calm, setCalm] = useState(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setCalm); }, []);
  // Opening shows it straight away (set while rendering, React's pattern for state that follows a prop); closing waits for the slide.
  if (open && !shown) setShown(true);

  useEffect(() => {
    if (open) {
      y.setValue(calm ? 0 : height);
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 3 }).start();
    } else if (shown) {
      Animated.timing(y, { toValue: calm ? 0 : height, duration: calm ? 0 : 200, useNativeDriver: true }).start(() => setShown(false));
    }
  }, [open, calm, height, y, shown]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 120 || g.vy > 1.1) onClose();
      else Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
    },
  }), [y, onClose]);

  const dim = y.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: "clamp" });
  return (
    <Modal visible={shown} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View pointerEvents="none" testID="modal-dim" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.5)", opacity: dim }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={closeLabel ?? "Close"} />
        <Animated.View accessibilityViewIsModal testID={testID} style={[styles.sheet, { backgroundColor: c.card, maxHeight: height * 0.88, paddingBottom: Math.max(16, insets.bottom + 8),
          transform: [{ translateY: y }] }]}>
          <View {...pan.panHandlers} style={{ paddingTop: 10, paddingBottom: 4, alignItems: "center" }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} accessibilityElementsHidden />
          </View>
          <ScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8 }}>
            {title ? <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_SCALE.figure}
              style={{ color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4, paddingHorizontal: 6, paddingBottom: 8, textTransform: "capitalize" }}>{title}</Text> : null}
            {children}
            {closeLabel ? (
              <Pressable onPress={() => { tap(); onClose(); }} accessibilityRole="button" testID={testID ? `${testID}-close` : undefined}
                style={({ pressed }) => [styles.close, { borderColor: c.line, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{closeLabel}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  close: { marginTop: 8, minHeight: 48, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
