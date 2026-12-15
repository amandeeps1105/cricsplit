import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { BlurView } from "expo-blur";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { loadManagesTeam } from "@/lib/data";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { HomeIcon, PeopleIcon, PlusIcon, UserIcon, WalletIcon } from "./icons";

/**
 * The floating tab bar (website src/components/TabBar.tsx): Home, Teams, the round "+" for a new match (captains and
 * treasurers), Payments, Profile.
 * - Glass (4z, W19): see-through with a bright top edge and inner glow; real blur on iPhone, the same look without
 *   blur on Android (as the website fakes refraction). "Reduce transparency" gives a solid bar.
 * - A bright pill (the lens) behind the selected tab slides there in 260 ms; none on screens that aren't a tab; no
 *   slide with "Reduce motion".
 * - Slims while scrolling down (W20): 68 → 52, labels fade (screen readers still read them), "+" to 0.8. Full again
 *   when scrolling up, at the top, on a tap of the bar, or on another screen (`reportScroll` from PavilionScreen).
 */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  return (
    <FloatingBar current={state.routes[state.index]?.name}
      go={(name) => { const r = state.routes.find((x) => x.name === name); if (r) navigateToTab(r.key); }} />
  );
}

export type TabName = "home" | "teams" | "payments" | "profile";

/** The same bar on screens outside the tabs (a team, a match...), as on the website. */
export function StackTabBar({ current }: { current?: TabName }) {
  return <FloatingBar current={current} go={(name) => router.navigate(`/${name as TabName}`)} />;
}

// --- Slim while scrolling down (W20) -------------------------------------------------------------------------------

const STEP = 10;
const TOP = 8;
const MIN_SCROLL = 80;
let compact = false;
let anchor = 0;
const listeners = new Set<() => void>();
function setCompact(v: boolean) {
  if (compact === v) return;
  compact = v;
  listeners.forEach((l) => l());
}

/** A screen scrolled: y = offset, max = how far it can scroll. Called by PavilionScreen. */
export function reportScroll(y: number, max: number) {
  if (max < MIN_SCROLL || y <= TOP) {
    anchor = Math.max(0, y);
    return setCompact(false);
  }
  if (y > max) return; // the bounce past the end
  if (y - anchor > STEP) {
    anchor = y;
    setCompact(true);
  } else if (anchor - y > STEP) {
    anchor = y;
    setCompact(false);
  } else if ((compact && y > anchor) || (!compact && y < anchor)) {
    anchor = y; // keep measuring from the furthest point in the current direction
  }
}

/** Full size again (another screen, a tap on the bar). */
export function resetBar() {
  anchor = 0;
  setCompact(false);
}

function useCompact() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => compact);
}

function useA11yFlag(read: () => Promise<boolean>, event: "reduceMotionChanged" | "reduceTransparencyChanged") {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    read().then((v) => { if (live) setOn(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener(event, setOn);
    return () => { live = false; sub.remove(); };
  }, [read, event]);
  return on;
}

// --- The bar --------------------------------------------------------------------------------------------------------

const FULL = 68;
const SLIM = 52;
const TABS: { name: TabName; label: string; Icon: typeof HomeIcon }[] = [
  { name: "home", label: "Home", Icon: HomeIcon }, { name: "teams", label: "Teams", Icon: PeopleIcon },
  { name: "payments", label: "Payments", Icon: WalletIcon }, { name: "profile", label: "Profile", Icon: UserIcon },
];

function FloatingBar({ current, go }: { current?: string; go: (name: string) => void }) {
  const c = useColors();
  // The round "+" only for captains and treasurers (as on the website).
  const { data: manages } = useQuery({ queryKey: keys.managesTeam, queryFn: loadManagesTeam, staleTime: 60_000 });
  const insets = useSafeAreaInsets();
  const slim = useCompact();
  const reduceMotion = useA11yFlag(AccessibilityInfo.isReduceMotionEnabled, "reduceMotionChanged");
  const solid = useA11yFlag(AccessibilityInfo.isReduceTransparencyEnabled, "reduceTransparencyChanged");

  // Another screen: full size.
  useEffect(() => { resetBar(); }, [current]);

  // 0 = full, 1 = slim.
  const [size] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) size.setValue(slim ? 1 : 0);
    else Animated.timing(size, { toValue: slim ? 1 : 0, duration: 200, useNativeDriver: false }).start();
  }, [slim, reduceMotion, size]);

  // The lens: where each tab sits, and a slide to the selected one.
  const [spots, setSpots] = useState<Record<string, { x: number; w: number }>>({});
  const [lensX] = useState(() => new Animated.Value(0));
  const [lensW] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  const spot = current ? spots[current] : undefined;
  useEffect(() => {
    if (!spot) return;
    if (!placed.current || reduceMotion) {
      lensX.setValue(spot.x);
      lensW.setValue(spot.w);
      placed.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(lensX, { toValue: spot.x, duration: 260, useNativeDriver: false }),
      Animated.timing(lensW, { toValue: spot.w, duration: 260, useNativeDriver: false }),
    ]).start();
  }, [spot, reduceMotion, lensX, lensW]);
  const onTabLayout = (name: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setSpots((s) => (s[name]?.x === x && s[name]?.w === width ? s : { ...s, [name]: { x, w: width } }));
  };

  const height = size.interpolate({ inputRange: [0, 1], outputRange: [FULL, SLIM] });
  const labelOpacity = size.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" });
  const labelHeight = size.interpolate({ inputRange: [0, 1], outputRange: [15, 0] });
  const plusScale = size.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] });

  const glassFill = solid ? (c.dark ? "#10151c" : "#ffffff") : c.dark ? "rgba(22,28,37,0.62)" : "rgba(255,255,255,0.55)";
  const edge = c.dark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.95)";
  const lensFill = c.dark ? "rgba(255,255,255,0.16)" : "#ffffff";
  const inactive = c.dark ? "rgba(242,244,247,0.65)" : "rgba(11,15,20,0.65)";

  const tab = ({ name, label, Icon }: (typeof TABS)[number]) => {
    const on = current === name;
    return (
      <Pressable key={name} onPress={() => { resetBar(); go(name); }} onLayout={onTabLayout(name)} accessibilityRole="tab"
        accessibilityState={{ selected: on }} accessibilityLabel={label} testID={`tab-${name}`} style={styles.item}>
        <Icon size={23} color={on ? c.ink : inactive} strokeWidth={on ? 2 : 1.8} />
        <Animated.Text maxFontSizeMultiplier={1.3} numberOfLines={1} importantForAccessibility="no"
          style={{ color: on ? c.ink : inactive, fontFamily: on ? font.semibold : font.medium, fontSize: 11.5, opacity: labelOpacity, height: labelHeight }}>
          {label}
        </Animated.Text>
      </Pressable>
    );
  };

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 10 }}>
      <Animated.View testID="tab-bar" accessibilityHint={slim ? "Compact" : undefined}
        style={[styles.bar, { height, borderColor: edge, backgroundColor: Platform.OS === "ios" && !solid ? "transparent" : glassFill }]}
        onTouchStart={() => resetBar()}>
        {Platform.OS === "ios" && !solid && (
          <BlurView intensity={40} tint={c.dark ? "systemChromeMaterialDark" : "systemChromeMaterialLight"} style={[StyleSheet.absoluteFill, { borderRadius: 30, overflow: "hidden" }]} />
        )}
        {/* The shine: a bright top edge and a soft inner glow (the website's .glass-bar). */}
        {!solid && <View pointerEvents="none" style={[styles.shine, { borderTopColor: edge, backgroundColor: c.dark ? "rgba(255,255,255,0.03)" : "rgba(255,255,255,0.25)" }]} />}
        {spot && (
          <Animated.View pointerEvents="none" testID="tab-lens"
            style={[styles.lens, { left: lensX, width: lensW, backgroundColor: lensFill, borderColor: edge }]} />
        )}
        <View style={styles.row}>
          {tab(TABS[0])}
          {tab(TABS[1])}
          {manages ? (
            <Animated.View style={{ transform: [{ scale: plusScale }] }}>
              <Pressable onPress={() => router.push("/new")} accessibilityRole="button" accessibilityLabel="New match" testID="tab-new"
                style={({ pressed }) => [styles.plus, { backgroundColor: c.cta, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                <PlusIcon size={26} color={c.ctaInk} strokeWidth={2.2} />
              </Pressable>
            </Animated.View>
          ) : null}
          {tab(TABS[2])}
          {tab(TABS[3])}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderRadius: 30, borderWidth: 1, overflow: "visible", justifyContent: "center",
    shadowColor: "#101828", shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  shine: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 30, borderTopWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 6 },
  lens: { position: "absolute", top: 6, bottom: 6, borderRadius: 24, borderWidth: 1,
    // No elevation: on Android it would draw the pill over the icons.
    shadowColor: "#101828", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  item: { flex: 1, alignItems: "center", gap: 2, minHeight: 44, justifyContent: "center" },
  plus: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center",
    shadowColor: "#0b0f14", shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
});
