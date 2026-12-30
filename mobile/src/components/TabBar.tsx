import { router, usePathname } from "expo-router";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { tap } from "@/lib/haptics";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { loadManagesTeam, loadNewMatch, loadNewMatchChooser } from "@/lib/data";
import { keys, queryClient } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { ChevronIcon, HomeIcon, PeopleIcon, PlusIcon, RefreshIcon, UserIcon, WalletIcon } from "./icons";
import { Sheet } from "./Sheet";
import { setAppShortcuts } from "@/lib/native";
import { TeamBadge } from "./pavilion";

/**
 * The floating tab bar (owner, 18 Dec 2026: "split dock"): a four-tab bar (Home, Teams, Payments, Profile)
 * with the round green "+" for a new match beside it (captains and treasurers; players get the full-width bar).
 * - The same look as the sliding tabs everywhere else (`GlassTabs`; owner, 30 Dec 2026, before: ink): a blue-grey track with a
 *   white lens by day, steel with a light lens at night. Solid, so the page never shines through the names.
 * - The lens behind the selected tab, one width that fits the longest label ("Payments"), always inside the bar, springs there on the
 *   phone's graphics side; the selected icon pops; a light tick on each tap. No spring with "Reduce motion".
 * - Hides while scrolling down, back on the slightest scroll up, at the top, at the very bottom, on another screen
 *   (`reportScroll` from PavilionScreen). The pinned green buttons slide down with it. "Reduce motion": always shown.
 * - The website keeps its own bar (owner's choice).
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

// --- Hide while scrolling down (owner, 18 Dec 2026; before: slim, W20) ----------------------------------------------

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
  if (y >= max - 2) return setCompact(false); // the very bottom: back, so the tabs are there when the page ends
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

/** Shown again (another screen, a tap on the bar). */
export function resetBar() {
  anchor = 0;
  setCompact(false);
}

/** Whether the bar is hidden right now (the pinned green buttons slide down with it). */
export function useBarHidden() {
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

const H = 64;
/** Between the lens and the bar's edge. */
const GAP = 4;
const TABS: { name: TabName; label: string; Icon: typeof HomeIcon }[] = [
  { name: "home", label: "Home", Icon: HomeIcon }, { name: "teams", label: "Teams", Icon: PeopleIcon },
  { name: "payments", label: "Payments", Icon: WalletIcon }, { name: "profile", label: "Profile", Icon: UserIcon },
];
/** How far the bar travels to hide (plus the phone's bottom inset). */
export const BAR_TRAVEL = H + 26;

function FloatingBar({ current, go }: { current?: string; go: (name: string) => void }) {
  const c = useColors();
  // The round "+" only for captains and treasurers (as on the website).
  const { data: manages } = useQuery({ queryKey: keys.managesTeam, queryFn: loadManagesTeam, staleTime: 60_000 });
  // "+" works out the team before it moves (owner, 17 Dec: New match loaded twice). With one team it opens that team's
  // New match straight away, its form already loaded; otherwise "Which team played?".
  const { data: chooser } = useQuery({ queryKey: keys.chooser, queryFn: loadNewMatchChooser, staleTime: 60_000, enabled: !!manages });
  const only = chooser && chooser.access.canCreateMatch && chooser.managed.length === 1 ? chooser.managed[0].id : null;
  useEffect(() => {
    if (only) void queryClient.prefetchQuery({ queryKey: keys.newMatch(only), queryFn: () => loadNewMatch(only), staleTime: 60_000 });
  }, [only]);
  // "New match" menu (website NewMatchMenu, owner 20 Dec 2026): the ways to start a match in a sheet from the bottom; with only
  // one way, the "+" goes straight there. On a team's screens it's for that team.
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const here = /^\/team\/([0-9a-f-]{36})(?:\/|$)/.exec(path)?.[1];
  const managed = chooser?.managed ?? [];
  const one = managed.find((t) => t.id === here) ?? (managed.length === 1 ? managed[0] : null);
  const among = one ? [one] : managed;
  const canMake = !!chooser?.access.canCreateMatch;
  const ways = [
    { href: one && canMake ? `/team/${one.id}/match/new` : "/new", title: "New match", hint: "Pick who played, then add the costs", icon: PlusIcon },
    { href: canMake && among.some((t) => t.played) ? (one ? `/team/${one.id}/match/new?repeat=1` : "/new?do=repeat") : null,
      title: "Repeat last match", hint: "Same players, ground and shared costs", icon: RefreshIcon },
    { href: chooser?.access.availabilityOpen && among.some((t) => t.role === "captain") ? (one ? `/new?do=ask&team=${one.id}` : "/new?do=ask") : null,
      title: "Ask who's playing", hint: "Players reply In, Maybe or Out", icon: PeopleIcon },
  ].filter((w): w is typeof w & { href: string } => !!w.href);
  // App icon shortcuts (0.6.0): Pay for everyone; New match and Collect for whoever runs a team.
  const collect = managed.length === 1 ? `/team/${managed[0].id}/payments` : "/teams";
  useEffect(() => {
    if (manages === undefined || (manages && !chooser)) return;
    void setAppShortcuts(manages ? { newMatch: only ? `/team/${only}/match/new` : "/new", collect } : null);
  }, [manages, chooser, only, collect]);
  const openNew = () => {
    tap();
    if (ways.length > 1) return setMenu(true);
    router.push(only ? `/team/${only}/match/new` : "/new");
  };
  const insets = useSafeAreaInsets();
  const reduceMotion = useA11yFlag(AccessibilityInfo.isReduceMotionEnabled, "reduceMotionChanged");
  const hidden = useBarHidden() && !reduceMotion;

  // Another screen: shown.
  useEffect(() => { resetBar(); }, [current]);

  // Slide away and back, on the graphics side.
  const [drop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(drop, { toValue: hidden ? BAR_TRAVEL + insets.bottom : 0, duration: hidden ? 220 : 260, useNativeDriver: true }).start();
  }, [hidden, drop, insets.bottom]);

  // The pill: one width for every tab (fits the longest label), springs to the selected one.
  const [spots, setSpots] = useState<Record<string, { x: number; w: number }>>({});
  const [labels, setLabels] = useState<Record<string, number>>({});
  const [pillX] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  const spot = current ? spots[current] : undefined;
  const widest = Math.max(0, ...Object.values(labels));
  const [barW, setBarW] = useState(0);
  const pillW = Math.max(56, Math.round(widest) + 18);
  // The outer tabs move in just enough for the lens to stay inside the bar (GAP from its edge) and centred on Home and Profile.
  const side = barW > 0 && widest > 0 ? Math.max(GAP, Math.ceil((4 / 3) * (GAP + pillW / 2 - barW / 8))) : GAP;
  useEffect(() => {
    if (!spot || !widest) return; // placed only once the labels are measured, so it never jumps on first show
    const centred = spot.x + spot.w / 2 - pillW / 2;
    const to = barW > 0 ? Math.min(Math.max(centred, GAP), barW - GAP - pillW) : centred;
    if (!placed.current || reduceMotion) {
      pillX.setValue(to);
      placed.current = true;
      return;
    }
    Animated.spring(pillX, { toValue: to, useNativeDriver: true, speed: 16, bounciness: 7 }).start();
  }, [spot, pillW, widest, barW, reduceMotion, pillX]);
  const onTabLayout = (name: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setSpots((s) => (s[name]?.x === x && s[name]?.w === width ? s : { ...s, [name]: { x, w: width } }));
  };
  const onLabelLayout = (name: string) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setLabels((s) => (s[name] === w ? s : { ...s, [name]: w }));
  };

  const plusBg = c.pitch;
  const plusInk = c.dark ? "#0b0f14" : "#ffffff";

  return (
    <Animated.View pointerEvents="box-none" testID="tab-dock" accessibilityHint={hidden ? "Hidden" : undefined}
      style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 10, flexDirection: "row", alignItems: "center", gap: 8,
        transform: [{ translateY: drop }] }}>
      <View testID="tab-bar" onTouchStart={() => resetBar()}
        style={[styles.bar, { backgroundColor: c.tabsSolid, borderColor: c.dark ? "rgba(255,255,255,0.16)" : "rgba(20,45,70,0.07)" }]}>
        {spot && widest > 0 && (
          <Animated.View pointerEvents="none" testID="tab-lens"
            style={[styles.pill, { width: pillW, backgroundColor: c.tabsLens, transform: [{ translateX: pillX }] },
              c.dark ? styles.pillNight : styles.pillDay]} />
        )}
        <View testID="tab-row" style={[styles.row, { paddingHorizontal: side }]} onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
          {TABS.map((t) => (
            <Tab key={t.name} t={t} on={current === t.name} color={c.ink} reduceMotion={reduceMotion}
              onPress={() => { tap(); resetBar(); go(t.name); }} onLayout={onTabLayout(t.name)} onLabelLayout={onLabelLayout(t.name)} />
          ))}
        </View>
      </View>
      {manages ? (
        <Pressable onPress={openNew} accessibilityRole="button" accessibilityLabel="New match" testID="tab-new"
          style={({ pressed }) => [styles.plus, { backgroundColor: plusBg, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
          <PlusIcon size={28} color={plusInk} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      <Sheet open={menu} onClose={() => setMenu(false)} testID="new-menu">
        {one ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <TeamBadge name={one.name} logoUrl={one.logo_url} size={28} />
            <Text style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 14 }}>{one.name}</Text>
          </View>
        ) : (
          <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 14, paddingHorizontal: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
            You&apos;ll pick the team next.
          </Text>
        )}
        <View style={{ marginTop: 4 }}>
          {ways.map((w) => (
            <Pressable key={w.title} accessibilityRole="button" testID={`new-${w.title.split(" ")[0].toLowerCase()}`}
              onPress={() => { setMenu(false); router.push(w.href as never); }}
              style={({ pressed }) => ({ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 10,
                backgroundColor: pressed ? c.wash : "transparent" })}>
              <View style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: c.wash, alignItems: "center", justifyContent: "center" }}>
                <w.icon size={21} color={c.ink} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{w.title}</Text>
                <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 14 }}>{w.hint}</Text>
              </View>
              <ChevronIcon size={18} color={c.muted} />
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Animated.View>
  );
}

/** One tab; its icon pops when it becomes the selected one. */
function Tab({ t, on, color, reduceMotion, onPress, onLayout, onLabelLayout }: {
  t: (typeof TABS)[number]; on: boolean; color: string; reduceMotion: boolean;
  onPress: () => void; onLayout: (e: LayoutChangeEvent) => void; onLabelLayout: (e: LayoutChangeEvent) => void;
}) {
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on || reduceMotion) return;
    pop.setValue(0.82);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 12 }).start();
  }, [on, reduceMotion, pop]);
  return (
    <Pressable onPress={onPress} onLayout={onLayout} accessibilityRole="tab" accessibilityState={{ selected: on }}
      accessibilityLabel={t.label} testID={`tab-${t.name}`} style={[styles.item, { opacity: on ? 1 : 0.72 }]}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <t.Icon size={22} color={color} strokeWidth={on ? 2.1 : 1.8} />
      </Animated.View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} importantForAccessibility="no" onLayout={onLabelLayout}
        style={{ color, fontFamily: font.semibold, fontSize: 11 }}>
        {t.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, height: H, borderRadius: H / 2, borderWidth: 1, justifyContent: "center",
    boxShadow: "0px 12px 28px -8px rgba(12,24,38,0.45)" },
  row: { flexDirection: "row", alignItems: "center" },
  pill: { position: "absolute", top: 4, bottom: 4, left: 0, borderRadius: H / 2 },
  pillDay: { boxShadow: "0px 3px 8px -2px rgba(20,40,60,0.28)" },
  pillNight: { borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  item: { flex: 1, alignItems: "center", gap: 2, minHeight: 48, justifyContent: "center" },
  plus: { width: H, height: H, borderRadius: H / 2, alignItems: "center", justifyContent: "center",
    boxShadow: "0px 12px 24px -8px rgba(12,24,38,0.45)" },
});
