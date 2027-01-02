import { OFFLINE_LOAD, OfflineError, useOffline } from "@/lib/net";
import { useKeyboard } from "@/lib/keyboard";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
  Animated, Easing, PanResponder, Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { BETA_STRIP, GRADE_COLORS, OnObsidian, useColors } from "@/theme/colors";
import { withTap, tick } from "@/lib/haptics";
import { font } from "@/theme/fonts";
import { IS_BETA } from "@/lib/config";
import { BAR_TRAVEL, reportScroll, StackTabBar, useBarHidden, type TabName } from "./TabBar";
import { ArrowIcon, BackIcon, CheckIcon } from "./icons";
import { Grass, GRASS_ROOM, useU } from "./photos";
import { Press } from "./Press";

/**
 * "Pavilion", the website's design (src/app/globals.css, src/components/kit.tsx and
 * ui.ts) for the app: a morning sky at the top of each screen, white cards for
 * reading, and one dark obsidian card per screen for the number that matters, with a
 * colour glow in its corner. Labels are small mono capitals like a bank receipt;
 * amounts are light Urbanist with a small ₹ and faded paise.
 */

const SKY = { light: require("../../assets/sky-light.png"), dark: require("../../assets/sky-dark.png") };
export const GLOW = require("../../assets/obs-glow.png");

// ---------------------------------------------------------------------------
// Text

/** Text in Urbanist; any ₹ inside is drawn with the website's ₹ font (Urbanist has none). */
/**
 * Large text (security round, group 4): text grows with the phone's font size up to 1.6 times, enough for "largest"
 * on most phones while rows, amounts and buttons still fit. Big numbers, labels and buttons stop a little earlier.
 */
export const TEXT_SCALE = { body: 1.6, control: 1.4, figure: 1.3 } as const;

export function T({ children, style, ...rest }: TextProps & { children?: React.ReactNode }) {
  const c = useColors();
  return (
    <Text maxFontSizeMultiplier={TEXT_SCALE.body} {...rest} style={[{ color: c.ink, fontFamily: font.regular, fontSize: 16 }, style]}>
      {withRupee(children)}
    </Text>
  );
}

function withRupee(children: React.ReactNode): React.ReactNode {
  if (typeof children === "string" && children.includes("₹")) {
    return children.split("₹").flatMap((part, i) => (i === 0 ? [part] : [<Text key={i} style={{ fontFamily: font.rupee }}>₹</Text>, part]));
  }
  if (Array.isArray(children)) return children.map((ch, i) => (typeof ch === "string" ? <Text key={`r${i}`}>{withRupee(ch)}</Text> : ch));
  return children;
}

/** Small receipt-style label (`label-mono`). */
export function LabelMono({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text maxFontSizeMultiplier={TEXT_SCALE.control} style={[{ fontFamily: font.mono, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: color ?? c.muted }, style]}>
      {children}
    </Text>
  );
}

/** A rupee amount in the hero style: light digits, small raised ₹, faded paise (`HeroAmount`). */
export function HeroAmount({ paise, size = 44, decimals = true, color, hidden, testID }: {
  paise: number; size?: number; decimals?: boolean; color?: string; hidden?: boolean; testID?: string;
}) {
  const c = useColors();
  const ink = color ?? c.ink;
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100).toLocaleString("en-IN");
  const rest = String(abs % 100).padStart(2, "0");
  const label = `${neg ? "minus " : ""}₹${rupees}${decimals ? `.${rest}` : ""}`;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }} accessible accessibilityLabel={hidden ? "Amount hidden" : label} testID={testID}>
      <Text maxFontSizeMultiplier={TEXT_SCALE.figure} style={{ color: ink, fontFamily: font.rupee, fontSize: size * 0.56, marginTop: size * 0.12, marginRight: size * 0.1 }}>{neg ? "−₹" : "₹"}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE.figure} style={{ color: ink, fontFamily: font.light, fontSize: size, lineHeight: size * 1.1, letterSpacing: -size * 0.045 }}>
        {hidden ? "••••" : rupees}
        {decimals && !hidden ? <Text style={{ opacity: 0.42 }}>.{rest}</Text> : null}
      </Text>
    </View>
  );
}

/** An amount in a list (`numerals`): ₹ from its own font, tabular digits. */
/**
 * The big amount, counting up the first time it's shown. Only this number redraws while it counts, not the whole
 * screen: the screen used to redraw ~30 times while sliding in (smoothness round, owner 17 Dec 2026).
 */
export function CountUpAmount(props: React.ComponentProps<typeof HeroAmount>) {
  const shown = useCountUp(props.paise);
  return <HeroAmount {...props} paise={shown} />;
}

export function Amount({ text, color, size = 17, weight = font.semibold }: { text: string; color?: string; size?: number; weight?: string }) {
  const c = useColors();
  return <T style={{ color: color ?? c.ink, fontFamily: weight, fontSize: size, letterSpacing: -size * 0.02, fontVariant: ["tabular-nums"] }}>{text}</T>;
}

// ---------------------------------------------------------------------------
// Sky, header and obsidian card

export function Sky({ height }: { height: number }) {
  const c = useColors();
  return <Image source={c.dark ? SKY.dark : SKY.light} resizeMode="stretch" style={{ position: "absolute", top: 0, left: 0, right: 0, height }} />;
}

/**
 * The shadow under anything see-through (bell, back arrow, "…", the board). Never `elevation` there: Android draws that shadow under the
 * whole shape, so it shows through the glass as an octagon (owner, 30 Dec 2026). `boxShadow` is drawn only outside the shape.
 */
export const GLASS_SHADOW = "0px 6px 14px -4px rgba(24,40,58,0.3)";

/** How much room a screen leaves at its end for the bottom bar; `GroundSheet` ends itself with it on `flush` screens. */
export const EndRoom = createContext(130);

/** A round glass button at the top of a screen: back, bell (website `.sky-btn`, Under Lights). */
export function SkyButton({ onPress, label, children, testID }: { onPress: () => void; label: string; children: React.ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={withTap(onPress)} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} testID={testID}
      style={({ pressed }) => [styles.skyBtn, { backgroundColor: c.dark ? "rgba(16,24,34,0.55)" : "rgba(255,255,255,0.55)",
        borderColor: c.dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)", transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
      {children}
    </Pressable>
  );
}

/** A frosted pill on the sky (Team profile, Edit). */
export function SkyPill({ title, onPress, testID, icon }: { title: string; onPress: () => void; testID?: string; icon?: React.ReactNode }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} testID={testID}
      style={({ pressed }) => [styles.skyPill, { backgroundColor: c.dark ? "rgba(16,21,28,0.8)" : "rgba(255,255,255,0.8)",
        borderColor: c.dark ? "rgba(16,21,28,0.9)" : "rgba(255,255,255,0.9)", transform: [{ scale: pressed ? 0.95 : 1 }] }, icon ? { flexDirection: "row", gap: 6, alignItems: "center" } : null]}>
      {icon}
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{title}</Text>
    </Pressable>
  );
}

export function BackButton() {
  return (
    <SkyButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} testID="back">
      <BackIcon size={22} />
    </SkyButton>
  );
}

/**
 * The sky header (`HeroHeader`): back button, bell and actions on the right, a mono
 * eyebrow and a big title. `tall` leaves room for the obsidian card to overlap it.
 */
export function HeroHeader({ back, eyebrow, title, right, tall = true, bell }: {
  back?: boolean; eyebrow?: React.ReactNode; title: React.ReactNode; right?: React.ReactNode; tall?: boolean; bell?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: tall ? 96 : 24 }}>
      <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        {back ? <BackButton /> : <View />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{bell}{right}</View>
      </View>
      <View style={{ marginTop: 8 }}>
        {eyebrow ? <LabelMono color={c.dark ? "rgba(242,244,247,0.7)" : "rgba(11,15,20,0.7)"}>{eyebrow}</LabelMono> : null}
        {typeof title === "string"
          ? <Text accessibilityRole="header" style={[styles.h1, { color: c.ink, marginTop: 4 }]}>{title}</Text>
          : <View style={{ marginTop: 4 }}>{title}</View>}
      </View>
    </View>
  );
}

/** The obsidian card (`.obs`): dark gradient, colour glow top-right, a faint ball seam bottom-right. */
export function ObsCard({ children, overlap = true, style, padded = true, testID }: {
  children: React.ReactNode; overlap?: boolean; style?: StyleProp<ViewStyle>; padded?: boolean; testID?: string;
}) {
  const c = useColors();
  // The gradient is drawn at the card's measured size, and redrawn when it changes: on Android a "100%" SVG could
  // keep its first size when the card grew (the player card opening on "Loading…", owner 17 Dec), leaving the rest of
  // the card see-through. The solid colour underneath keeps it dark whatever the gradient does.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    // Android draws a shadow only under a view with its own background, so the outer view carries the card colour too.
    <View testID={testID} style={[styles.obsShadow, { backgroundColor: c.obs1 }, overlap && { marginTop: -80 }, style]}>
      <View style={[styles.obs, { backgroundColor: c.obs1 }]} testID={testID ? `${testID}-body` : undefined}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize((old) => (old && Math.round(old.w) === Math.round(w) && Math.round(old.h) === Math.round(h) ? old : { w, h }));
        }}>
        <Svg key={size ? `${Math.round(size.w)}x${Math.round(size.h)}` : "auto"} style={StyleSheet.absoluteFill}
          width={size ? size.w : "100%"} height={size ? size.h : "100%"} testID={testID ? `${testID}-gradient` : undefined}>
          <Defs>
            <RadialGradient id="obs" cx="0" cy="0" rx="1.3" ry="1" fx="0" fy="0" gradientUnits="objectBoundingBox">
              <Stop offset="0" stopColor={c.obs2} />
              <Stop offset="0.62" stopColor={c.obs1} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#obs)" />
        </Svg>
        <Image source={GLOW} style={{ position: "absolute", width: 400, height: 400, right: -168, top: -184 }} />
        <Seam />
        <OnObsidian>
          <View style={padded ? { padding: 20 } : undefined}>{children}</View>
        </OnObsidian>
      </View>
    </View>
  );
}

/** The faint ball (circle, seams, stitches) in the obsidian card's bottom-right corner. */
export function Seam() {
  return (
    <Svg width={224} height={224} viewBox="0 0 200 200" fill="none" stroke="#fff" strokeOpacity={0.15}
      style={{ position: "absolute", right: -72, bottom: -80 }} pointerEvents="none">
      <Circle cx="100" cy="100" r="96" strokeWidth="2" />
      <Path d="M58 12c30 40 30 136 0 176M142 12c-30 40-30 136 0 176" strokeWidth="2" />
      <Path d="M50 16c30 40 30 128 0 168M150 16c-30 40-30 128 0 168" strokeWidth="5" strokeDasharray="2 9" strokeLinecap="round" />
    </Svg>
  );
}

/** A thin divider inside the obsidian card. */
export const ObsRule = () => <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.1)", marginVertical: 16 }} />;

/** A small frosted chip on the obsidian card. */
export function ObsChip({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ height: 30, paddingHorizontal: 11, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
      {typeof children === "string" ? <T style={{ color: "#fff", fontFamily: font.semibold, fontSize: 12.5 }}>{children}</T> : children}
    </View>
  );
}

/** A ring that fills to `pct` (the "Collected" ring, the settled ring round the avatar). */
export function Ring({ pct, size, width, color, track, children }: {
  pct: number; size: number; width: number; color: string; track: string; children?: React.ReactNode;
}) {
  const r = (size - width) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={width} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={width} fill="none" strokeLinecap="butt"
          strokeDasharray={`${(len * Math.max(0, Math.min(100, pct))) / 100} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

/** Counts up to the amount when it first shows (`CountUp`), then holds still. */
// Amounts already counted up while the app runs: opening the screen again shows them at once.
const countedUp = new Set<number>();

export function useCountUp(target: number, ms = 500) {
  const [v, setV] = useState(() => (countedUp.has(target) ? target : 0));
  const animated = useRef(false);
  useEffect(() => {
    let raf = 0;
    // State changes only in frame callbacks: an amount counts up the first time it's shown, then it jumps.
    if (animated.current || target === 0 || countedUp.has(target)) {
      if (target !== 0) animated.current = true;
      raf = requestAnimationFrame(() => setV(target));
      return () => cancelAnimationFrame(raf);
    }
    animated.current = true;
    countedUp.add(target);
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// ---------------------------------------------------------------------------
// Screens

/** A screen with the sky behind its top, pull-to-refresh, and room for the floating tab bar. */
/**
 * `tabBar`: true on the tab screens (the tabs layout draws the bar); a tab name ("teams") or
 * "none" on other screens draws the same bar here, as the website does; false for none (forms).
 */
export function PavilionScreen({ children, onRefresh, skyHeight = 300, tabBar = true, testID, footer, scrollRef, bar, flush }: {
  children: React.ReactNode; onRefresh?: () => Promise<unknown>; skyHeight?: number; tabBar?: boolean | TabName | "none"; testID?: string;
  /** To jump to a section (Help's "For players", "FAQs"). */
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  /** A button pinned above the tab bar (`BottomAction`): Finalize, Pay, Create match. */
  footer?: React.ReactNode;
  /** The small top bar (`CompactHeader`), pinned and frosted while the page scrolls under it (website `TopBar`). */
  bar?: React.ReactNode;
  /** The screen ends in a `GroundSheet` (or grass): that runs to the very bottom, behind the bar, with no blank strip after it. */
  flush?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const ownRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pageRef = scrollRef ?? ownRef;
  const keyboard = useKeyboard(pageRef);
  const u = useU();
  // The bar's top edge is 74 up; the rest is the gap between it and the last line (owner, 30 Dec 2026: less blank space).
  const bottom = (tabBar ? 108 : 32) + insets.bottom + (footer ? 84 : 0);
  const [barH, setBarH] = useState(BAR_H);
  // The pinned green buttons slide down to the bottom edge when the tab bar hides (owner, 18 Dec).
  const barHidden = useBarHidden();
  const [footerDrop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(footerDrop, { toValue: barHidden && tabBar ? BAR_TRAVEL - 16 : 0, duration: barHidden ? 220 : 260, useNativeDriver: true }).start();
  }, [barHidden, tabBar, footerDrop]);
  return (
    <View style={{ flex: 1, backgroundColor: c.chalk, paddingBottom: keyboard.room }} testID={testID} onFocus={keyboard.onFocus}>
      <ScrollView ref={pageRef} onLayout={keyboard.moved} onContentSizeChange={keyboard.moved} automaticallyAdjustKeyboardInsets contentContainerStyle={flush ? { flexGrow: 1 } : { flexGrow: 1, paddingBottom: Math.max(u * GRASS_ROOM, bottom) }} keyboardShouldPersistTaps="handled"
        // The tab bar slims while scrolling down (4z, W20).
        // 30 updates a second is plenty for the bar to slim; half the work of 60 (smoothness round).
        scrollEventThrottle={32} onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          keyboard.scrolled(contentOffset.y);
          if (tabBar) reportScroll(contentOffset.y, contentSize.height - layoutMeasurement.height);
        }}
        // Pull to refresh in the ball's red, with a tick as it catches (0.6.0).
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} tintColor={c.ball} colors={[c.ball]} progressBackgroundColor={c.card} onRefresh={async () => {
          tick();
          setRefreshing(true);
          try { await onRefresh(); } finally { setRefreshing(false); }
        }} /> : undefined}>
        <Sky height={skyHeight} />
        {/* Every screen ends on the grass and the boundary rope (owner, 30 Dec 2026); a GroundSheet brings its own. */}
        {flush ? null : <Grass />}
        {bar ? <View style={{ height: barH }} /> : null}
        <EndRoom.Provider value={bottom}>{children}</EndRoom.Provider>
      </ScrollView>
      {bar ? (
        <View testID="top-bar" style={{ position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" }}
          onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h !== barH) setBarH(h); }}>
          {/* iPhone blurs cheaply; on Android a plain frosted tint (smoothness round, owner 17 Dec). */}
          {Platform.OS === "ios" ? <BlurView intensity={30} tint={c.dark ? "dark" : "light"} style={StyleSheet.absoluteFill} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.sky1, opacity: Platform.OS === "ios" ? 0.7 : 0.94 }]} />
          {bar}
        </View>
      ) : null}
      <OfflineBanner bottom={(tabBar ? 86 : 0) + insets.bottom + (footer ? 84 : 0) + 10} />
      {footer ? (
        <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: (tabBar ? 86 : 0) + insets.bottom,
          transform: [{ translateY: footerDrop }] }}>
          <View pointerEvents="box-none" style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: tabBar ? 8 : 16 }}>
            {footer}
          </View>
        </Animated.View>
      ) : null}
      {typeof tabBar === "string" && <StackTabBar current={tabBar === "none" ? undefined : tabBar} />}
    </View>
  );
}

/**
 * "You're offline" over a screen that still shows its last data (4o): no internet, or the last refresh couldn't reach
 * CricSplit. Pull down to try again; it goes by itself once the internet is back.
 */
export function OfflineBanner({ bottom = 10 }: { bottom?: number }) {
  const c = useColors();
  const offline = useOffline();
  if (!offline) return null;
  // Above the tab bar (and a pinned button), so it never covers Back or the bell; taps pass through it.
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 12, right: 12, bottom }}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" testID="offline-banner"
        style={{ borderRadius: 16, backgroundColor: c.goldSoft, borderWidth: 1, borderColor: c.goldInk + "40", paddingHorizontal: 14, paddingVertical: 10 }}>
        <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14 }}>{OFFLINE_LOAD}</T>
      </View>
    </View>
  );
}

/**
 * The dimmed screen behind a pop-up (player card, "Check before you record", "Finalize this match?"). The dim is its
 * own layer, apart from the tap-outside-to-close catcher: on the owner's Android phone a dim painted on the catcher
 * didn't show (17 Dec). Taps on the pop-up never reach the catcher (it sits underneath).
 */
export function ModalBackdrop({ children, onClose, closeLabel = "Close", padding = 16 }: {
  children: React.ReactNode; onClose?: () => void; closeLabel?: string; padding?: number;
}) {
  // Above the phone's own Back, Home and Recents buttons: they lay over the first-visit tour's Skip and Next (Android 11, 2 Jan 2027).
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(11,15,20,0.55)" }]} testID="modal-dim" />
      {onClose ? <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={closeLabel} /> : null}
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "center", padding, paddingBottom: padding + bottom }}>{children}</View>
    </View>
  );
}

/** The page body under the header: 16 px sides, as `ui.page` / `ui.pageHero`. */
export const Body = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) =>
  <View style={[{ paddingHorizontal: 16 }, style]}>{children}</View>;

/**
 * While a screen's data loads: its outline (the real header and grey shapes where the content
 * goes, softly pulsing), as the website's PageSkeleton. On an error, a message and Try again.
 * Screens opened before show their last data at once (query.ts), so this is mostly the first visit.
 */
export function Loading({ error, onRetry, title, eyebrow, hero = true, rows = 4, back }: {
  error?: unknown; onRetry?: () => void; title?: string; eyebrow?: string; hero?: boolean; rows?: number; back?: boolean;
}) {
  const c = useColors();
  const offline = useOffline() || error instanceof OfflineError;
  // Nothing saved for this screen yet and no internet (React Query waits while offline): say so, with Try again (4o).
  if (error || offline) {
    return (
      <View style={{ flex: 1, backgroundColor: c.chalk }}>
        <Sky height={260} />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 }}>
          <T style={{ fontFamily: font.semibold, textAlign: "center" }} testID={offline ? "offline-full" : undefined}>
            {offline ? "You're offline. Connect to the internet and try again." : "Couldn't load this. Check your internet connection."}
          </T>
          {onRetry && <SmallButton title="Try again" onPress={onRetry} />}
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.chalk }} accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }} testID="skeleton">
      <Sky height={hero ? 300 : 200} />
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: hero ? 96 : 24 }}>
        <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {back ? <BackButton /> : <View />}
          <Bone w={44} h={44} r={22} />
        </View>
        <View style={{ marginTop: 8, gap: 8 }}>
          {eyebrow ? <LabelMono color={c.dark ? "rgba(242,244,247,0.7)" : "rgba(11,15,20,0.7)"}>{eyebrow}</LabelMono> : <Bone w={96} h={14} />}
          {title ? <Text style={[styles.h1, { color: c.ink }]}>{title}</Text> : <Bone w={176} h={32} />}
        </View>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        {hero && (
          <View style={[styles.obsShadow, { marginTop: -80 }]}>
            <View style={[styles.obs, { backgroundColor: c.obs1, padding: 20, gap: 12 }]}>
              <Bone w={96} h={14} dark />
              <Bone w={160} h={44} dark />
              <Bone w="100%" h={10} dark />
              <Bone w="100%" h={48} r={16} dark />
            </View>
          </View>
        )}
        <View style={{ marginTop: 28, marginBottom: 12 }}><Bone w={128} h={20} /></View>
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          {Array.from({ length: rows }, (_, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14,
              borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <Bone w={40} h={40} r={20} />
              <View style={{ flex: 1, gap: 8 }}>
                <Bone w="40%" h={16} />
                <Bone w="60%" h={12} />
              </View>
              <Bone w={56} h={16} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** A list's outline inside a screen that's already showing (Admin's sections); an error shows Try again. */
export function ListSkeleton({ error, onRetry, rows = 5 }: { error?: unknown; onRetry?: () => void; rows?: number }) {
  const c = useColors();
  if (error) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 32, gap: 14 }}>
        <T style={{ fontFamily: font.semibold, textAlign: "center" }}>Couldn't load this. Check your internet connection.</T>
        {onRetry && <SmallButton title="Try again" onPress={onRetry} />}
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }} testID="skeleton"
      style={[styles.card, { marginTop: 16, backgroundColor: c.card, borderColor: c.line }]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14,
          borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
          <Bone w={40} h={40} r={20} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone w="45%" h={16} />
            <Bone w="65%" h={12} />
          </View>
          <Bone w={48} h={16} />
        </View>
      ))}
    </View>
  );
}

// One shared pulse for every grey shape on screen (one animation, not one per shape).
const pulse = new Animated.Value(1);
let pulsing = 0;
function usePulse() {
  useEffect(() => {
    if (pulsing++ === 0) {
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])).start();
    }
    return () => { if (--pulsing === 0) { pulse.stopAnimation(); pulse.setValue(1); } };
  }, []);
  return pulse;
}

/** A grey shape in a skeleton (`bg-wash animate-pulse`); `dark` on the obsidian card. */
export function Bone({ w, h, r = 8, dark }: { w: number | `${number}%`; h: number; r?: number; dark?: boolean }) {
  const c = useColors();
  const opacity = usePulse();
  return <Animated.View style={{ width: w, height: h, borderRadius: r, opacity, backgroundColor: dark ? "rgba(255,255,255,0.12)" : c.wash }} />;
}

/** "Beta: test data only" strip at the very top of every Beta screen (as on beta.cricsplit.com). */
export function BetaStrip() {
  if (!IS_BETA) return null;
  return (
    <View style={{ backgroundColor: BETA_STRIP.background, paddingVertical: 4, paddingHorizontal: 12 }}>
      <Text style={{ color: BETA_STRIP.text, fontFamily: font.bold, fontSize: 12, textAlign: "center" }}>Beta: test data only. Real matches go on cricsplit.com</Text>
    </View>
  );
}

/** A full-screen form page (login, welcome): sky, safe area, scroll, keyboard. */
export function FormScreen({ children, testID, ground, grass }: { children: React.ReactNode; testID?: string;
  /** The screen draws its own photo ground (Under Lights): no sky, no bottom padding. */
  ground?: boolean;
  /** A calm page without a photo: it ends on the grass and the rope. */
  grass?: boolean;
}) {
  const c = useColors();
  const u = useU();
  const pageRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const keyboard = useKeyboard(pageRef);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.chalk }} edges={ground ? ["left", "right"] : ["left", "right", "bottom"]} testID={testID} onFocus={keyboard.onFocus}>
      <ScrollView ref={pageRef} onLayout={keyboard.moved} onContentSizeChange={keyboard.moved} scrollEventThrottle={32} onScroll={(e) => keyboard.scrolled(e.nativeEvent.contentOffset.y)} style={{ marginBottom: keyboard.room }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: grass ? u * GRASS_ROOM : ground ? 0 : 40, flexGrow: 1 }}>
        {grass ? <Grass /> : null}
        {ground ? null : <Sky height={300} />}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Cards, chips, avatars

/**
 * The standard card (website `.card-surface`, Under Lights): 26 round, one thin edge, a soft shadow. At night it is clearly
 * lighter than the page, from a lighter top to a darker bottom.
 */
export function Card({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={[styles.card, c.dark ? styles.cardShadowDark : styles.cardShadow, { backgroundColor: c.card1, borderColor: c.cardEdge }, style]}>
      {c.dark ? <LinearGradient pointerEvents="none" colors={[c.card1, c.card2]} style={[StyleSheet.absoluteFill, { borderRadius: 25 }]} /> : null}
      {children}
    </View>
  );
}

/** A card holding rows divided by lines (`ui.card divide-y`). */
export function ListCard({ children, label, style }: { children: React.ReactNode; label?: string; style?: StyleProp<ViewStyle> }) {
  return <Card style={[{ overflow: "hidden" }, style]}><View accessibilityLabel={label}>{children}</View></Card>;
}

/** One row of a list card: left, title and subtitle, right, chevron; optional content below. */
export function Row({ left, title, subtitle, right, onPress, chevron = !!onPress, first, testID, children, tint }: {
  left?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; onPress?: () => void;
  chevron?: boolean; first?: boolean; testID?: string; children?: React.ReactNode; tint?: string;
}) {
  const c = useColors();
  const body = (
    <View style={{ paddingHorizontal: 16, paddingVertical: 13, minHeight: 64, justifyContent: "center", gap: 10, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.line, backgroundColor: tint }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {left}
        <View style={{ flex: 1, gap: 3 }}>
          {typeof title === "string" ? <T numberOfLines={2} style={{ fontFamily: font.semibold, fontSize: 16 }}>{title}</T> : title}
          {typeof subtitle === "string" ? <T numberOfLines={2} style={{ color: c.muted, fontSize: 13.5 }}>{subtitle}</T> : subtitle}
        </View>
        {right}
        {chevron && <ChevronRight />}
      </View>
      {children}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{body}</Pressable>;
}

export function ChevronRight({ color }: { color?: string }) {
  const c = useColors();
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color ?? c.muted} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9 6l6 6-6 6" />
    </Svg>
  );
}

export type Tone = "neutral" | "plain" | "green" | "gold" | "red";
export function tone(c: ReturnType<typeof useColors>, t: Tone) {
  return {
    neutral: [c.wash, c.muted],
    // Grey and clear on a card at night too (your role in a team).
    plain: [c.dark ? "rgba(242,244,247,0.09)" : "rgba(11,15,20,0.09)", c.dark ? "rgba(242,244,247,0.8)" : "rgba(11,15,20,0.8)"],
    green: [c.turf, c.pitch], gold: [c.goldSoft, c.goldInk], red: [c.ballSoft, c.owe],
  }[t];
}

export function Chip({ children, tone: t = "neutral" }: { children: React.ReactNode; tone?: Tone }) {
  const c = useColors();
  const [bg, fg] = tone(c, t);
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2.5, alignSelf: "flex-start" }}>
      <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: fg, fontFamily: font.bold, fontSize: 12, textTransform: "capitalize" }}>{children}</T>
    </View>
  );
}

/** A number or email that's verified or not: solid, with a sign, so it's clear on every ground, day and night (owner, 30 Dec 2026). */
export function VerifiedPill({ ok = true }: { ok?: boolean }) {
  const ink = ok ? "#ffffff" : "#3a2500";
  return (
    <View testID={ok ? "pill-verified" : "pill-not-verified"} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", backgroundColor: ok ? "#0b7f50" : "#f5b942",
      borderRadius: 999, paddingLeft: 7, paddingRight: 10, paddingVertical: 3 }}>
      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
        <Path d={ok ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v8M12 18.5v.1"} />
      </Svg>
      <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: ink, fontFamily: font.bold, fontSize: 12.5 }}>{ok ? "Verified" : "Not Verified"}</T>
    </View>
  );
}

export function Avatar({ name, src, size = 40, top }: { name: string; src?: string | null; size?: number;
  /** In a list: level with the name, however many lines follow (owner, 30 Dec 2026). */
  top?: boolean }) {
  const c = useColors();
  const at = top ? ({ alignSelf: "flex-start" } as const) : null;
  if (src) return <Image source={{ uri: src }} accessibilityLabel={name} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.wash }, at]} />;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  const [bg, fg] = c.av[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % c.av.length];
  return (
    <View accessibilityLabel={name} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }, at]}>
      <Text allowFontScaling={false} style={{ color: fg, fontFamily: font.bold, fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

/** "Office XI" -> "OX", "TCS" -> "TCS", "Weekend Warriors" -> "WW" (website's teamInitials). */
export function teamInitials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) {
    const w = words[0];
    return /^[A-Z0-9]{2,4}$/.test(w) ? w : w.slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

const BADGE_TONES = { green: ["#0b3e3f", "#15907f"], blue: ["#24324a", "#4e5f7c"], gold: ["#9a3f0c", "#f0a040"] } as const;

export function TeamBadge({ name, logoUrl, size = 46, tone = "green" }: { name: string; logoUrl?: string | null; size?: number; tone?: keyof typeof BADGE_TONES }) {
  const radius = size * 0.32;
  if (logoUrl) {
    return <Image source={{ uri: logoUrl }} accessibilityLabel={`${name} logo`} style={[{ width: size, height: size, borderRadius: radius }, styles.badgeShadow]} />;
  }
  return <TeamInitials name={name} size={size} radius={radius} colors={tone === "green" ? null : BADGE_TONES[tone]} />;
}

/** The plain mark: Under Lights' ink tile (logo-1 → logo-2), or a fixed tone for the opponent. */
function TeamInitials({ name, size, radius, colors }: { name: string; size: number; radius: number; colors: readonly [string, string] | null }) {
  const c = useColors();
  return (
    <View style={[{ width: size, height: size, borderRadius: radius }, styles.badgeShadow]} accessibilityLabel={name}>
      <LinearGradient colors={colors ?? [c.logo1, c.logo2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.85 }}
        style={{ flex: 1, borderRadius: radius, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.25)" }}>
        <Text allowFontScaling={false} style={{ color: "#fff", fontFamily: font.bold, fontSize: size * 0.34 }}>{teamInitials(name)}</Text>
      </LinearGradient>
    </View>
  );
}

/** Form (A+ to E) as a letter disc; "New" when there's no history yet. */
export function GradeBadge({ grade, size = 28 }: { grade: string | null; size?: number }) {
  const c = useColors();
  const g = grade ? GRADE_COLORS[grade] : null;
  return (
    <View accessibilityRole="image" accessibilityLabel={grade ? `Form ${grade}` : "New, no history yet"} testID="grade-badge"
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: g?.bg ?? c.wash }}>
      <Text allowFontScaling={false} style={{ color: g?.fg ?? c.muted, fontFamily: font.bold, fontSize: size * (!grade ? 0.3 : grade === "A+" ? 0.38 : 0.48) }}>{grade ?? "New"}</Text>
    </View>
  );
}

/** `tip`: an ⓘ beside the title (InfoTip), as the website's SectionTitle + <Tip />. */
export function SectionTitle({ children, right, first, tip }: { children: React.ReactNode; right?: React.ReactNode; first?: boolean; tip?: React.ReactNode }) {
  const c = useColors();
  const title = typeof children === "string"
    ? <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4, textTransform: "capitalize" }}>{titleCase(children)}</Text>
    : children;
  return (
    <View style={{ marginTop: first ? 8 : 26, marginBottom: 11, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
      {tip ? <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>{title}{tip}</View> : title}
      {right}
    </View>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  const c = useColors();
  return (
    <Card style={{ paddingHorizontal: 24, paddingVertical: 34, alignItems: "center" }}>
      <T style={{ fontFamily: font.semibold, fontSize: 18, textTransform: "capitalize", textAlign: "center" }}>{title}</T>
      {children ? <T style={{ marginTop: 4, color: c.muted, fontSize: 15, textAlign: "center", maxWidth: 320 }}>{children}</T> : null}
    </Card>
  );
}

/** Coloured message boxes (`ui.error`, `ui.success`, gold notes). */
export function Note({ children, tone: t = "gold", onPress, testID, role }: {
  children: React.ReactNode; tone?: Tone; onPress?: () => void; testID?: string; role?: "alert" | "status";
}) {
  const c = useColors();
  const [bg, fg] = tone(c, t);
  const inner = (
    <View style={{ backgroundColor: bg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <T style={{ color: fg, fontFamily: font.medium, fontSize: 14.5, lineHeight: 20 }}>{children}</T> : children}</View>
      {onPress ? <ChevronRight color={fg} /> : null}
    </View>
  );
  return onPress
    ? <Press onPress={onPress} accessibilityRole="button" testID={testID}>{inner}</Press>
    : <View testID={testID} accessibilityRole={role === "alert" ? "alert" : undefined} accessibilityLiveRegion="polite">{inner}</View>;
}

export function ErrorText({ children }: { children: string | null | undefined }) {
  if (!children) return null;
  return <Note tone="red" role="alert" testID="form-error">{children}</Note>;
}

// ---------------------------------------------------------------------------
// Buttons and inputs (ui.button, buttonGhost, buttonSmall...)

const SMALL_WORDS = new Set(["on", "to", "of", "and", "or", "a", "an", "for", "in", "vs", "at", "by"]);
/**
 * "Send code on WhatsApp" shows as "Send Code on WhatsApp": every word capitalised but the small joining ones (website `normal-case`).
 * Put inside a Text with `textTransform: "capitalize"`; the words themselves stay as written (screen readers, tests).
 */
export function titleCase(text: string): React.ReactNode {
  const words = text.split(" ");
  if (!words.some((w, i) => i > 0 && SMALL_WORDS.has(w))) return text;
  return words.map((w, i) => {
    const sep = i ? " " : "";
    return i > 0 && SMALL_WORDS.has(w) ? <Text key={i} style={{ textTransform: "none" }}>{sep}{w}</Text> : `${sep}${w}`;
  });
}

export function Button({ title, busyTitle, onPress, busy, disabled, variant = "primary", testID, icon, iconAfter, tight }: {
  title: string; busyTitle?: string; onPress: () => void; busy?: boolean; disabled?: boolean;
  variant?: "primary" | "ghost" | "whatsapp" | "link"; testID?: string; icon?: React.ReactNode;
  /** An icon after the words ("Pay ₹1,105 →"). */
  iconAfter?: React.ReactNode;
  /** Two side by side: less room at the ends, so the words stay on one line. */
  tight?: boolean;
}) {
  const c = useColors();
  const off = disabled || busy;
  const label = busy && busyTitle ? busyTitle : title;
  if (variant === "link") {
    return (
      <Pressable onPress={withTap(onPress)} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} hitSlop={10} testID={testID} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: off ? c.muted : c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize", textDecorationLine: off ? "none" : "underline", textDecorationColor: c.line }}>{label}</Text>
      </Pressable>
    );
  }
  const bg = variant === "primary" ? c.cta : variant === "whatsapp" ? "#0a7a4d" : c.card;
  const fg = variant === "primary" ? c.ctaInk : variant === "whatsapp" ? "#fff" : c.ink;
  return (
    <Pressable onPress={withTap(onPress)} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }} testID={testID}
      style={({ pressed }) => [styles.button, { backgroundColor: variant === "ghost" && pressed ? c.wash : bg, opacity: busy ? 0.85 : off ? 0.5 : pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
        variant === "ghost" ? { borderWidth: 1, borderColor: c.line } : null, tight ? { paddingHorizontal: 10 } : null]}>
      {busy ? <ActivityIndicator color={fg} /> : icon}
      <Text maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: fg, fontFamily: font.bold, fontSize: 17, textTransform: "capitalize" }}>{titleCase(label)}</Text>
      {busy ? null : iconAfter}
    </Pressable>
  );
}

export function SmallButton({ title, onPress, primary, danger, whatsapp, disabled, resting, busy, testID, icon, accessibilityLabel }: {
  /** With `disabled`: full strength instead of faded ("Coming Soon"). */
  resting?: boolean;
  title: string; onPress: () => void; primary?: boolean; danger?: boolean; whatsapp?: boolean; disabled?: boolean; busy?: boolean; testID?: string; icon?: React.ReactNode;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const off = disabled || busy;
  const bg = whatsapp ? "#0a7a4d" : danger ? c.ball : primary ? c.cta : c.card;
  const fg = whatsapp || danger ? "#fff" : primary ? c.ctaInk : c.ink;
  return (
    <Pressable onPress={withTap(onPress)} disabled={off} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ disabled: !!off, busy: !!busy }} testID={testID}
      style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, alignSelf: "flex-start",
        backgroundColor: bg === c.card && pressed ? c.wash : bg, borderWidth: primary || danger || whatsapp ? 0 : 1, borderColor: c.line, opacity: busy ? 0.85 : off && !resting ? 0.6 : pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon}
      <Text maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: fg, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{title}</Text>
    </Pressable>
  );
}

/** Asks first (`ConfirmSubmit`), then runs and shows any error. `big`: a full-size button, for the main choices on a screen. */
export function ConfirmButton({ title, busyTitle, confirmLabel, question, run, danger, primary, testID, big, tight, icon, disabled, onBusy }: {
  title: string; busyTitle?: string; confirmLabel: string; question: string; run: () => Promise<{ error?: string }>; danger?: boolean; primary?: boolean; testID?: string;
  big?: boolean; tight?: boolean; icon?: React.ReactNode; disabled?: boolean; /** So the button beside it can wait too. */ onBusy?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const working = (v: boolean) => { setBusy(v); onBusy?.(v); };
  const ask = () => Alert.alert(title, question, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: danger ? "destructive" : "default", onPress: async () => {
      working(true);
      const r = await run();
      working(false);
      if (r.error) Alert.alert("Couldn't do that", r.error);
    } },
  ]);
  return big
    ? <Button title={title} busyTitle={busyTitle} variant={primary ? "primary" : "ghost"} icon={icon} tight={tight} busy={busy} disabled={disabled} testID={testID} onPress={ask} />
    : <SmallButton title={title} primary={primary} busy={busy} disabled={disabled} testID={testID} onPress={ask} />;
}

export type InputRef = React.ComponentRef<typeof TextInput>;

/** `placeholderOnly`: no label above, the label is the placeholder (the website's Add a player form). */
export function Field({ label, prefix, optional, style, inputRef, placeholderOnly, ...input }: TextInputProps & {
  label: string; prefix?: string; optional?: boolean; inputRef?: React.Ref<InputRef>; placeholderOnly?: boolean;
}) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  if (placeholderOnly && !input.placeholder) input = { ...input, placeholder: label };
  return (
    <View style={{ gap: 6 }}>
      {!placeholderOnly && <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>
        {label}{optional ? <Text style={{ fontFamily: font.regular }}> (optional)</Text> : null}
      </Text>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {prefix ? (
          <View style={{ minHeight: 54, paddingLeft: 2, paddingRight: 2, justifyContent: "center" }}>
            <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 16 }}>{prefix}</Text>
          </View>
        ) : null}
        <TextInput ref={inputRef} accessibilityLabel={label} placeholderTextColor={c.muted + "b3"} maxFontSizeMultiplier={TEXT_SCALE.control} {...input}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }} onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[{ flex: 1, minWidth: 0, minHeight: 54, borderWidth: focused ? 1.5 : 1, borderColor: focused ? c.ink : c.line, backgroundColor: c.field, borderRadius: 18,
            paddingHorizontal: 16, fontSize: 17, fontFamily: font.medium, color: c.ink }, style]} />
      </View>
    </View>
  );
}

export function Hint({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<TextStyle>; testID?: string }) {
  const c = useColors();
  return <T testID={testID} style={[{ color: c.muted, fontSize: 14, lineHeight: 20 }, style]}>{children}</T>;
}

/** On/off switch row (the website's switch buttons). */
export function SwitchRow({ title, hint, value, onChange, testID, locked }: {
  title: string; hint: string; value: boolean; onChange: (on: boolean) => Promise<void>; testID?: string;
  /** Shown but can't be changed (Account safety notifications). */
  locked?: boolean;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: font.semibold }}>{title}</T>
        <T style={{ color: c.muted, fontSize: 12.5, lineHeight: 17 }}>{hint}</T>
      </View>
      <Switch value={value} disabled={busy || locked} accessibilityLabel={title} testID={testID} trackColor={{ true: c.pitch, false: c.line }} thumbColor="#ffffff"
        onValueChange={async (on) => { setBusy(true); try { await onChange(on); } finally { setBusy(false); } }} />
    </View>
  );
}

/** A shortcut tile under the obsidian card: rounded square icon, label, red count. */
export function Shortcut({ icon, label, onPress, badge, testID }: { icon: React.ReactNode; label: string; onPress: () => void; badge?: number; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge}` : label} testID={testID}
      style={({ pressed }) => ({ width: 76, alignItems: "center", gap: 8, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <View style={[{ width: 56, height: 56, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }, styles.tileShadow]}>
        {icon}
        {badge ? <Badge n={badge} ring={c.chalk} style={{ position: "absolute", right: -6, top: -6 }} /> : null}
      </View>
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12.5 }}>{label}</Text>
    </Pressable>
  );
}

/** The red count bubble (bell, shortcuts, tabs). */
/** The count bubble (bell, tabs): ink on the page, as on the website (Under Lights). `ring` is kept for older callers. */
export function Badge({ n, text, ring: _ring, style, testID }: { n?: number; text?: string; ring: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={[{ minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }, style]}>
      <Text allowFontScaling={false} style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 11 }}>{text ?? n}</Text>
    </View>
  );
}

/** Segmented tabs (Matches / Dues / Squad on a team). */
export function Segments<K extends string>({ items, value, onChange }: { items: { id: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: c.wash, borderRadius: 20, padding: 5, gap: 4 }}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <Press key={it.id} onPress={() => onChange(it.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`segment-${it.id}`}
            style={[{ flex: 1, minHeight: 46, borderRadius: 16, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 },
              on && [{ backgroundColor: c.card }, styles.tileShadow]]}>
            <Text style={{ color: on ? c.ink : c.muted, fontFamily: on ? font.semibold : font.medium, fontSize: 15.5, textTransform: "capitalize" }}>{it.label}</Text>
            {it.count !== undefined ? <Text style={{ color: c.muted, fontFamily: font.mono, fontSize: 11 }}>{it.count}</Text> : null}
          </Press>
        );
      })}
    </View>
  );
}

/** A small round icon well (lists, Activity). */
export function IconWell({ children, bg, size = 44, radius = 16 }: { children: React.ReactNode; bg?: string; size?: number; radius?: number }) {
  const c = useColors();
  return <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: bg ?? c.wash, alignItems: "center", justifyContent: "center" }}>{children}</View>;
}

const styles = StyleSheet.create({
  h1: { fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9 },
  skyBtn: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", borderWidth: 1, boxShadow: GLASS_SHADOW },
  skyPill: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, boxShadow: GLASS_SHADOW },
  obsShadow: { borderRadius: 28, shadowColor: "#101828", shadowOpacity: 0.45, shadowRadius: 30, shadowOffset: { width: 0, height: 24 }, elevation: 10 },
  obs: { borderRadius: 28, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  card: { borderRadius: 26, borderWidth: 1 },
  // Website --card-shadow: "0 10px 24px -16px rgb(18 40 58 / .35)" by day, "0 14px 26px -14px #000" at night.
  cardShadow: { shadowColor: "#12283a", shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  cardShadowDark: { shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  button: { minHeight: 56, borderRadius: 999, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonShadow: { shadowColor: "#0b0f14", shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  tileShadow: { shadowColor: "#101828", shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  badgeShadow: { shadowColor: "#101828", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
});

/** The dark knob you slide. */
const KNOB = 76;

/**
 * Slide to submit (the website's SlideSubmit): drag the knob to the end to send, so a stray tap never submits a payment. Slid: the whole
 * button turns dark with a spinner; saved: green with a tick, until the next screen opens. It goes back to the start only when it was
 * refused (owner, 30 Dec 2026: it went back for a moment, then the next screen came). `onSubmit` answers whether it was saved.
 * Screen readers get a plain "activate" action.
 */
export function SlideSubmit({ title, busyTitle, savedTitle = "Saved", disabled, onSubmit, testID }: {
  title: string; busyTitle?: string; savedTitle?: string; disabled?: boolean; onSubmit: () => Promise<boolean>; testID?: string;
}) {
  const c = useColors();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const [phase, setPhase] = useState<"idle" | "busy" | "saved">("idle");
  const off = phase !== "idle" || !!disabled;
  const max = Math.max(0, width - KNOB - 10);
  const run = useCallback(async () => {
    setPhase("busy");
    const ok = await onSubmit().catch(() => false);
    if (!ok) x.setValue(0);
    setPhase(ok ? "saved" : "idle");
  }, [onSubmit, x]);
  // Dragging moves the knob without re-rendering, so rebuilding this between gestures is cheap.
  const pan = useMemo(() => {
    const back = () => Animated.timing(x, { toValue: 0, duration: 260, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(max, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (max > 0 && g.dx >= max * 0.85) void run();
        else back();
      },
      onPanResponderTerminate: back,
    });
  }, [max, run, x]);
  const label = phase === "saved" ? savedTitle : phase === "busy" ? busyTitle ?? title : title;
  const ink = phase === "saved" ? c.card : phase === "busy" ? c.ctaInk : c.ink;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...(off ? {} : pan.panHandlers)} testID={testID}
      accessible accessibilityRole="button" accessibilityLabel={label} accessibilityHint={phase === "idle" ? "Slide right to send" : undefined}
      accessibilityState={{ disabled: off, busy: phase === "busy" }} accessibilityActions={[{ name: "activate" }]} accessibilityLiveRegion="polite"
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "activate" && !off) void run(); }}
      style={{ height: 64, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center", overflow: "hidden",
        borderColor: phase === "idle" ? c.line : "transparent", backgroundColor: phase === "saved" ? c.pitch : phase === "busy" ? c.cta : c.card }}>
      {phase === "idle" ? (
        <Animated.View testID="slide-knob" style={{ position: "absolute", left: 4, top: 4, width: KNOB, height: 54, borderRadius: 27, backgroundColor: c.cta, alignItems: "center",
          justifyContent: "center", opacity: disabled ? 0.4 : 1, transform: [{ translateX: x }] }}>
          <ArrowIcon size={22} color={c.ctaInk} strokeWidth={2.2} />
        </Animated.View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: phase === "idle" ? KNOB + 8 : 16, paddingRight: 12 }}>
        {phase === "busy" ? <ActivityIndicator color={c.ctaInk} /> : phase === "saved" ? <CheckIcon size={24} color={c.card} strokeWidth={2.6} /> : null}
        <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, color: disabled && phase === "idle" ? c.muted : ink, fontFamily: font.semibold, fontSize: 17, lineHeight: 21, textAlign: "center" }}>{label}</Text>
      </View>
    </View>
  );
}

/** After a slide was saved: the green tick stays up this long before the screen moves on. */
export const tickSeen = () => new Promise((done) => setTimeout(done, 700));

/** A choice from a short list (the website's <select>): tap to open the options below. */
export function Select<V extends string>({ label, placeholder, value, options, onChange, testID }: {
  label: string; placeholder?: string; value: V | ""; options: { value: V; label: string }[]; onChange: (v: V) => void; testID?: string;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View>
      <Press onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder ?? "choose"}`}
        accessibilityState={{ expanded: open }} testID={testID}
        style={{ minHeight: 54, borderWidth: 1, borderColor: open ? c.ink : c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: current ? c.ink : c.muted, fontFamily: font.medium, fontSize: 16 }}>{current?.label ?? placeholder ?? label}</Text>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Path d="M6 9l6 6 6-6" /></Svg>
      </Press>
      {open && (
        <View style={{ marginTop: 6, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
          {options.map((o, i) => (
            <Press key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: o.value === value }}
              style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: o.value === value ? c.wash : "transparent" }}>
              <Text style={{ color: c.ink, fontFamily: o.value === value ? font.semibold : font.medium, fontSize: 15 }}>{o.label}</Text>
            </Press>
          ))}
        </View>
      )}
    </View>
  );
}

/** The website's TopBar: back button, a small title and the bell on one line (Help, Delete account). */
/** A card lifted over the sky (Log in, Report a problem): the website's deeper shadow. */
export const LIFT = { shadowColor: "#101828", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 16 }, elevation: 8 } as const;

/** Height of the small top bar before it's measured. */
export const BAR_H = 74;

export function CompactHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <BackButton />
      <Text style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4, textTransform: "capitalize" }}>{title}</Text>
      {right}
    </View>
  );
}
