import { useMemo, useState } from "react";
import { Animated, PanResponder, Pressable, Text, View } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const WIDTH = 104;

/**
 * A list row that can be swiped left to show one action behind it ("Remind" on WhatsApp), as on the website
 * (src/components/SwipeRow.tsx). The same action is always also on the row itself, so swiping is only a shortcut;
 * up-and-down scrolling is left alone (a swipe counts only when it's clearly sideways).
 */
export function SwipeRow({ children, action, testID }: {
  children: React.ReactNode; testID?: string;
  action?: { label: string; icon?: React.ReactNode; onPress: () => void };
}) {
  const c = useColors();
  const [x] = useState(() => new Animated.Value(0));
  const pan = useMemo(() => {
    // Where the row rests (0 or -WIDTH); kept out of React state so a drag doesn't redraw the row.
    const rest = { at: 0 };
    const snap = (to: number) => {
      rest.at = to;
      Animated.timing(x, { toValue: to, duration: 220, useNativeDriver: true }).start();
    };
    return { snap, handlers: PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => x.setValue(Math.max(-WIDTH - 16, Math.min(0, rest.at + g.dx))),
    onPanResponderRelease: (_e, g) => snap(rest.at + g.dx < -WIDTH / 2 ? -WIDTH : 0),
    onPanResponderTerminate: () => snap(rest.at),
  }).panHandlers };
  }, [x]);
  if (!action) return <View testID={testID}>{children}</View>;
  return (
    <View style={{ overflow: "hidden" }} testID={testID}>
      <Pressable onPress={() => { pan.snap(0); action.onPress(); }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        testID={testID ? `${testID}-action` : undefined}
        style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: WIDTH, backgroundColor: "#0a7a4d", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
        {action.icon}
        <Text style={{ color: "#fff", fontFamily: font.semibold, fontSize: 14 }}>{action.label}</Text>
      </Pressable>
      <Animated.View {...pan.handlers} style={{ backgroundColor: c.card, transform: [{ translateX: x }] }}>
        {children}
      </Animated.View>
    </View>
  );
}
