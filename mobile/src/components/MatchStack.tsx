import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, Pressable, View, useWindowDimensions } from "react-native";
import { InfoTip } from "@/components/InfoTip";
import { T } from "@/components/pavilion";
import { tick } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** How far each ticket behind peeks out below the one before it. */
const PEEK = 13;
const SEEN = "cs-stack-seen";

/**
 * Finished matches as a pile of tickets (website `MatchStack`, owner 26 Dec 2026): two peek out from below; a swipe to the left
 * puts the front one at the back and shows the next older match, to the right brings it back, round and round. "See All 7" lays
 * them out as a list. The first time, the front ticket nudges left once to show it can be swiped. No movement with "Reduce motion".
 */
export function MatchStack({ label, tickets, testID = "match-stack" }: { label: string; tickets: React.ReactNode[]; testID?: string }) {
  const { width } = useWindowDimensions();
  const n = tickets.length;
  const [top, setTop] = useState(0);
  const [all, setAll] = useState(false);
  const [calm, setCalm] = useState(false);
  const [x] = useState(() => new Animated.Value(0));
  const [h, setH] = useState(0);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setCalm); }, []);

  // The nudge, once on this phone.
  useEffect(() => {
    if (n < 2 || all || calm) return;
    let gone = false;
    const t = setTimeout(async () => {
      if (gone || (await AsyncStorage.getItem(SEEN).catch(() => "1"))) return;
      void AsyncStorage.setItem(SEEN, "1").catch(() => {});
      Animated.sequence([
        Animated.timing(x, { toValue: -46, duration: 400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(x, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]).start();
    }, 900);
    return () => { gone = true; clearTimeout(t); };
  }, [n, all, calm, x]);

  // Moving the pile, and the finger's handlers. Plain values in here (not React state), so a drag doesn't redraw the pile.
  const pile = useMemo(() => {
    const state = { busy: false };
    const go = (dir: 1 | -1) => {
      if (state.busy || n < 2) return;
      state.busy = true;
      tick();
      void AsyncStorage.setItem(SEEN, "1").catch(() => {});
      const away = dir === 1 ? -width * 1.12 : width * 1.12;
      const done = () => { x.setValue(0); state.busy = false; };
      if (calm) { setTop((t) => (t + dir + n) % n); done(); return; }
      Animated.timing(x, { toValue: away, duration: 210, easing: Easing.out(Easing.ease), useNativeDriver: true }).start(() => {
        setTop((t) => (t + dir + n) % n);
        // Going back, the one before comes in from the side; going forward, the next one is already underneath.
        x.setValue(dir === 1 ? 0 : -away);
        if (dir === 1) done();
        else Animated.timing(x, { toValue: 0, duration: 330, easing: Easing.bezier(0.22, 0.8, 0.25, 1), useNativeDriver: true }).start(done);
      });
    };
    const handlers = PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => !state.busy && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        const far = Math.abs(g.dx) > width * 0.24 || (Math.abs(g.vx) > 0.45 && Math.abs(g.dx) > 28);
        if (far) go(g.dx < 0 ? 1 : -1);
        else Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 4 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }).panHandlers;
    return { go, handlers };
  }, [n, width, calm, x]);
  const go = pile.go;

  if (n < 2 || all) {
    return (
      <View accessibilityLabel={label} style={{ gap: 12 }} testID={n < 2 ? testID : `${testID}-all`}>
        {tickets.map((t, i) => <View key={i}>{t}</View>)}
        {n >= 2 && <Footer text={`${n} matches`} button="Stack Them" onPress={() => setAll(false)} />}
      </View>
    );
  }
  const peek = Math.min(2, n - 1);
  const order = Array.from({ length: peek + 1 }, (_v, k) => (top + k) % n);
  const rot = x.interpolate({ inputRange: [-width, 0, width], outputRange: ["-20deg", "0deg", "20deg"] });
  const lift = x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0, 1], extrapolate: "clamp" });
  return (
    <View>
      <View accessibilityLabel={label} testID={testID} style={{ height: h ? h + peek * PEEK : undefined }} {...pile.handlers}>
        {order.slice().reverse().map((i) => {
          const p = order.indexOf(i);
          if (p === 0) {
            return (
              <Animated.View key={`front-${i}`} onLayout={(e) => setH(e.nativeEvent.layout.height)}
                style={{ zIndex: 3, transform: [{ translateX: x }, { rotate: rot }] }}>
                {tickets[i]}
              </Animated.View>
            );
          }
          // The ones behind rise a little as the front one is pulled away.
          const y = Animated.add(p * PEEK, Animated.multiply(lift, -PEEK));
          const s = Animated.add(1 - p * 0.05, Animated.multiply(lift, 0.05));
          return (
            <Animated.View key={`back-${i}`} pointerEvents="none" importantForAccessibility="no-hide-descendants"
              style={{ position: "absolute", left: 0, right: 0, top: 0, height: h || undefined, zIndex: 3 - p,
                transform: [{ translateY: y }, { scale: s }], transformOrigin: "50% 100%" }}>
              {tickets[i]}
            </Animated.View>
          );
        })}
      </View>
      <Footer text={`${top + 1} of ${n}`} button={`See All ${n}`} onPress={() => setAll(true)} tip
        actions={[{ label: "Next older match", go: () => go(1) }, { label: "Match before", go: () => go(-1) }]} />
    </View>
  );
}

function Footer({ text, button, onPress, tip, actions }: {
  text: string; button: string; onPress: () => void; tip?: boolean; actions?: { label: string; go: () => void }[];
}) {
  const c = useColors();
  return (
    <View style={{ marginTop: 4, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }}
      // A screen reader swipes up and down on the count to move through the pile.
      accessibilityActions={actions?.map((a) => ({ name: a.label }))}
      onAccessibilityAction={(e) => actions?.find((a) => a.label === e.nativeEvent.actionName)?.go()}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T testID="stack-count" accessibilityLiveRegion="polite" style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{text}</T>
        {tip ? <InfoTip id="stack" label="swiping the tickets" /> : null}
      </View>
      <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: "center" }} testID="stack-toggle">
        <T style={{ fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline", textDecorationColor: c.line }}>{button}</T>
      </Pressable>
    </View>
  );
}
