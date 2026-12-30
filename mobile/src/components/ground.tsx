import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, Pressable, StyleSheet, Text, View, useWindowDimensions,
  type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, Line, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";
import { tap, thunk } from "@/lib/haptics";
import { useColors, type Palette } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { BackIcon, ChevronDownIcon } from "./icons";
import { EndRoom, GLASS_SHADOW, TEXT_SCALE, T, titleCase, useCountUp } from "./pavilion";

/**
 * "Under Lights" (owner, 23 to 29 Dec 2026), the app's copy of the website's building blocks: the photo of the ground at the
 * top of a screen, its header, the scoreboard strip, match tickets, sliding glass tabs and open/close sections. Sizes and
 * colours come from the website (src/app/globals.css, src/components/Ground.tsx, GroundHead.tsx, Ticket.tsx, GlassTabs.tsx,
 * Fold.tsx). The Live website is the reference: when it changes, change these.
 */

// ---------------------------------------------------------------------------
// Photos

/** The aerial photo under floodlights is bright: the strip on it gets darker glass. */
const BrightCtx = createContext(false);

export type GroundPhoto = "stadium" | "aerial" | "stumps" | "crease" | "bails" | "coin" | "rope";

const PHOTOS: Record<GroundPhoto | "edge", { day: number; night: number }> = {
  stadium: { day: require("../../assets/ul/stadium-day.webp"), night: require("../../assets/ul/stadium-night.webp") },
  aerial: { day: require("../../assets/ul/aerial-day.webp"), night: require("../../assets/ul/aerial-night.webp") },
  stumps: { day: require("../../assets/ul/stumps-day.webp"), night: require("../../assets/ul/stumps-night.webp") },
  crease: { day: require("../../assets/ul/crease-day.webp"), night: require("../../assets/ul/crease-night.webp") },
  bails: { day: require("../../assets/ul/bails-day.webp"), night: require("../../assets/ul/bails-night.webp") },
  coin: { day: require("../../assets/ul/coin-day.webp"), night: require("../../assets/ul/coin-night.webp") },
  rope: { day: require("../../assets/ul/rope-day.webp"), night: require("../../assets/ul/rope-night.webp") },
  edge: { day: require("../../assets/ul/edge-day.webp"), night: require("../../assets/ul/edge-night.webp") },
};
export const BALL_PHOTO = require("../../assets/ul/ball.webp");
export const photoOf = (p: GroundPhoto | "edge", c: Palette) => (c.dark ? PHOTOS[p].night : PHOTOS[p].day);

/** 1% of the screen's width, up to a large phone's (website `--u`): photos stop growing there. */
export function useU() {
  const { width } = useWindowDimensions();
  return Math.min(width / 100, 4.7);
}

/**
 * The cricket ground behind the top of a screen (website `Ground`). `height` is the photo's height and `room` how tall `top`
 * usually is, both in % of the screen's width. When `top` is taller (large text, a long heading), the photo slides down with
 * it under plain sky, so words never run over the stands.
 */
export function Ground({ photo, height, room, top, children, soft, bright, testID }: {
  photo: GroundPhoto; height: number; room: number; top: React.ReactNode; children: React.ReactNode;
  /** Three lines stand on the photo: it starts a little lower and its top edge fades into the sky (Collect). */
  soft?: boolean;
  /** The aerial photo under floodlights is bright: darker glass on the strip (website `ground-bright`). */
  bright?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const u = useU();
  const [topH, setTopH] = useState(0);
  const photoTop = Math.max(0, topH - u * room);
  return (
    <BrightCtx.Provider value={!!bright}>
      <View style={{ flexGrow: 1 }} testID={testID}>
        <View style={{ backgroundColor: c.phSky, zIndex: 0 }} onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))}>
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: photoTop, height: u * height, overflow: "hidden" }} testID="ground-photo">
            <Image source={photoOf(photo, c)} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
            {soft ? <LinearGradient colors={[c.phSky, c.phSky + "00"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 48 }} /> : null}
          </View>
          {top}
        </View>
        {children}
      </View>
    </BrightCtx.Provider>
  );
}

/** The part of the screen below the photo, rounded at the top (website `GroundSheet`). `grass` ends it on the mown grass. */
export function GroundSheet({ children, grass, style }: { children: React.ReactNode; grass?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const u = useU();
  const end = useContext(EndRoom);
  return (
    <View style={[styles.sheet, { backgroundColor: c.sheet2, borderTopColor: c.line, paddingBottom: grass ? Math.max(u * 67, end) : end }, style]}>
      <LinearGradient pointerEvents="none" colors={[c.sheet1, c.sheet2]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 420 }} />
      <LinearGradient pointerEvents="none" colors={[c.sheet2, c.sheet3]} style={{ position: "absolute", left: 0, right: 0, top: 420, bottom: 0 }} />
      {grass ? <Grass /> : null}
      <View style={{ paddingHorizontal: 16 }}>{children}</View>
    </View>
  );
}

/** Mown grass and the boundary rope at the end of a screen; no text ever stands on it. */
export function Grass() {
  const c = useColors();
  const u = useU();
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: u * 79.5 }}>
      <Image source={photoOf("edge", c)} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
      <LinearGradient colors={[c.sheet3, c.sheet3 + "80", c.sheet3 + "00"]} locations={[0.04, 0.3, 0.52]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// The words on the photo

export const PHOTO_TITLE: TextStyle = { fontFamily: font.medium, fontSize: 42, lineHeight: 45, letterSpacing: -1.9 };
export const PHOTO_LINE: TextStyle = { fontFamily: font.medium, fontSize: 17, lineHeight: 23 };
export const PHOTO_LABEL: TextStyle = { fontFamily: font.bold, fontSize: 13, lineHeight: 23, letterSpacing: 1.04, textTransform: "uppercase" };

/** A screen's name, large (website PHOTO_TITLE). */
export function PhotoTitle({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_SCALE.figure} style={[PHOTO_TITLE, { color: c.ink }, style]}>{children}</Text>;
}
/** A line under or above the name: names, dates, counts and sentences as written. */
export function PhotoLine({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <T style={[PHOTO_LINE, { color: c.ink, opacity: 0.85 }, style]}>{children}</T>;
}
/** A short label above the name, in capitals ("YOUR SQUADS"). */
export function PhotoLabel({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <T style={[PHOTO_LABEL, { color: c.ink, opacity: 0.85 }, style]}>{children}</T>;
}

/** A round glass button at the top of a screen: back, bell, "…" (website `.sky-btn`). */
export function SkyBtn({ onPress, label, children, testID, badge }: {
  onPress: () => void; label: string; children: React.ReactNode; testID?: string; badge?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} testID={testID}
      style={({ pressed }) => [styles.skyBtn, glassLook(c), { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
      {children}
      {badge}
    </Pressable>
  );
}

/** The glass over a photo: see-through with a bright rim (no blur on Android; the colour carries it). */
export const glassLook = (c: Palette): ViewStyle => ({
  backgroundColor: c.dark ? "rgba(16,24,34,0.55)" : "rgba(255,255,255,0.55)",
  borderWidth: 1, borderColor: c.dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)",
});

/** The back arrow on a photo: back to the screen before, or `fallback` if there is none. */
export function BackSky({ fallback = "/home", onPress }: { fallback?: string; onPress?: () => void }) {
  return (
    <SkyBtn label="Back" testID="back" onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback as never)))}>
      <BackIcon size={22} />
    </SkyBtn>
  );
}

/**
 * What stands on the photo at the top of a screen (website `GroundHead`): back arrow, the screen's own buttons and the bell,
 * then its name. `space` leaves the photo free under the words: [% of the screen's width, less this many pixels].
 */
export function GroundHead({ back, backTo, start, lead, actions, bell, space, children }: {
  back?: boolean; backTo?: string; start?: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode;
  /** The bell button (HeaderBell); left out where it would lead to the page itself. */
  bell?: React.ReactNode;
  space: [number, number]; children?: React.ReactNode;
}) {
  const u = useU();
  return (
    <View>
      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        <View style={{ minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          {start ?? (back ? <BackSky fallback={backTo} /> : <View />)}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 0 }}>{lead}{bell}{actions}</View>
        </View>
        {children ? <View style={{ paddingHorizontal: 6 }}>{children}</View> : null}
      </View>
      <View style={{ height: Math.max(0, u * space[0] - space[1]) }} />
    </View>
  );
}

/** The size at which an amount fits: "₹1,080" is large, "₹12,34,567.50" smaller. `room` is the free width, in %. */
function fitAmount(paise: number, room: number, width: number) {
  const chars = Math.floor(Math.abs(paise) / 100).toLocaleString("en-IN").length + (paise % 100 ? 3 : 0);
  return (room / (0.56 * chars + 0.45)) * (width / 100);
}

/** The big thin amount on the photo (website `PhotoAmount`), counting up the first time. Paise only when there are some. */
export function PhotoAmount({ paise, room = 86, max = 74, hidden, testID }: { paise: number; room?: number; max?: number; hidden?: boolean; testID?: string }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const shown = useCountUp(paise);
  const size = Math.min(max, fitAmount(paise, room, Math.min(width, 470)));
  const abs = Math.abs(Math.round(shown));
  const rupees = Math.floor(abs / 100).toLocaleString("en-IN");
  const rest = String(abs % 100).padStart(2, "0");
  const decimals = paise % 100 !== 0;
  const label = `${paise < 0 ? "minus " : ""}₹${Math.floor(Math.abs(paise) / 100).toLocaleString("en-IN")}${decimals ? `.${String(Math.abs(paise) % 100).padStart(2, "0")}` : ""}`;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", marginLeft: -2, marginTop: 2 }} accessible accessibilityLabel={hidden ? "Amount hidden" : label} testID={testID}>
      <Text maxFontSizeMultiplier={1} style={{ color: c.ink, fontFamily: font.rupee, fontSize: size * 0.5, marginTop: size * 0.1, marginRight: size * 0.06 }}>{paise < 0 ? "−₹" : "₹"}</Text>
      <Text maxFontSizeMultiplier={1} style={{ color: c.ink, fontFamily: font.thin, fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.055 }}>
        {hidden ? "••••" : rupees}
        {decimals && !hidden ? <Text style={{ opacity: 0.42 }}>.{rest}</Text> : null}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// The scoreboard strip and the buttons on the photo

export interface BoardFact { label: string; value: React.ReactNode; onPress?: () => void; testID?: string }

/** The scoreboard strip: two or three facts, each a tap if it leads somewhere (website `Board`). */
export function Board({ facts, label = "At a glance" }: { facts: BoardFact[]; label?: string }) {
  const c = useColors();
  const bright = useContext(BrightCtx);
  const divider = c.dark ? "rgba(242,244,247,0.16)" : "rgba(11,15,20,0.16)";
  return (
    <View accessibilityLabel={label} style={[styles.board, { backgroundColor: bright && c.dark ? c.glassBright : c.glassStrong,
      borderColor: c.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)" }]}>
      {facts.map((f, i) => {
        const body = (
          <>
            <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ fontSize: 13, color: bright && c.dark ? c.brightMuted : c.muted, textAlign: "center" }}>{f.label}</T>
            <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ fontSize: 16, fontFamily: font.semibold, textAlign: "center", fontVariant: ["tabular-nums"] }}>{f.value}</T>
          </>
        );
        const cell: ViewStyle = { flex: 1, minHeight: 44, paddingHorizontal: 6, paddingVertical: 2, justifyContent: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: divider };
        return f.onPress
          ? <Pressable key={f.label} onPress={() => { tap(); f.onPress?.(); }} accessibilityRole="button" testID={f.testID} style={({ pressed }) => [cell, { opacity: pressed ? 0.7 : 1 }]}>{body}</Pressable>
          : <View key={f.label} style={cell} testID={f.testID}>{body}</View>;
      })}
    </View>
  );
}

/** The one main button on a photo, and the quieter glass one beside it (website `ui.photoButton`, `ui.photoGlass`). */
export function PhotoButton({ title, onPress, glass, testID, accessibilityLabel, icon, iconAfter, wide }: {
  title: string; onPress: () => void; glass?: boolean; testID?: string; accessibilityLabel?: string;
  /** Before the words (WhatsApp on Remind, the clock on Payment sent). */
  icon?: React.ReactNode;
  /** After the words (the arrow on a player's Pay). */
  iconAfter?: React.ReactNode;
  /** A glass button that takes the whole row. */
  wide?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} testID={testID}
      style={({ pressed }) => [{ minHeight: 56, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: glass ? 24 : 20,
        flexDirection: "row", gap: 8, transform: [{ scale: pressed ? 0.95 : 1 }] }, glass ? [glassLook(c), wide ? { flex: 1 } : null] : { flex: 1, backgroundColor: c.cta }]}>
      {icon}
      <Text maxFontSizeMultiplier={TEXT_SCALE.control} numberOfLines={1}
        style={{ color: glass ? c.ink : c.ctaInk, fontFamily: font.bold, fontSize: 17, textTransform: "capitalize" }}>{titleCase(title)}</Text>
      {iconAfter}
    </Pressable>
  );
}

/** A small glass button in the row with the back arrow (website `ui.photoPill`: Repeat Last Match). */
export function PhotoPill({ title, onPress, testID, icon }: { title: string; onPress: () => void; testID?: string; icon?: React.ReactNode }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title} testID={testID}
      style={({ pressed }) => [{ minHeight: 46, borderRadius: 999, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 6,
        transform: [{ scale: pressed ? 0.95 : 1 }] }, glassLook(c), { backgroundColor: c.glassStrong }]}>
      {icon}
      <Text maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{titleCase(title)}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Tickets

/** A match date for the ticket: Sat / 22 / Nov. */
export function dateParts(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "UTC" }).format(d);
  return { top: part({ weekday: "short" }), main: part({ day: "numeric" }), bottom: part({ month: "short" }) };
}

/** In a pile (MatchStack) every ticket is as tall as the tallest, so they line up; 0 = its own height. */
export const TicketRoom = createContext(0);

type TicketLook = "plain" | "team" | "bat" | "lines";
const STUB_W = 108;
const NOTCH = 9;

/**
 * A match as a ticket (website `Ticket`): teams, ground and status on the left; the date or an amount on the coloured stub, with a
 * dashed tear line and two half-circle notches. `look`: plain paper, the team's mark behind (Next Match), bat and stumps (Last
 * Match), or a ground in fine lines (a finished match).
 */
export function Ticket({ title, children, stub, look = "plain", mark, onPress, onLongPress, testID, accessibilityLabel, minHeight }: {
  title?: React.ReactNode; children?: React.ReactNode; stub: React.ReactNode; look?: TicketLook;
  /** What stands faintly behind the words (TeamMark), for the "team" look. */
  mark?: React.ReactNode;
  onPress?: () => void; testID?: string; accessibilityLabel?: string; minHeight?: number;
  /** Hold for quick actions (0.6.0): a firm buzz, then the sheet. */
  onLongPress?: () => void;
}) {
  const c = useColors();
  const room = useContext(TicketRoom);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((s) => (Math.round(s.w) === Math.round(w) && Math.round(s.h) === Math.round(h) ? s : { w, h }));
  };
  const mainW = Math.max(0, size.w - STUB_W);
  const paper = look === "bat" ? c.ticketSky : c.ticketPaper;
  const body = (
    <View onLayout={onLayout} style={[{ flexDirection: "row", minHeight: Math.max(minHeight ?? 0, room) || undefined }, c.dark ? styles.ticketShadowDark : styles.ticketShadow]}>
      {size.w > 0 ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Defs>
            <SvgGradient id="stub" x1="0" y1="0" x2="0.55" y2="1">
              <Stop offset="0" stopColor={c.accent1} /><Stop offset="1" stopColor={c.accent2} />
            </SvgGradient>
            <SvgGradient id="team" x1="0" y1="0" x2="1" y2="0.6">
              <Stop offset="0" stopColor={c.ticketTeam1} /><Stop offset="1" stopColor={c.ticketTeam2} />
            </SvgGradient>
            <ClipPath id="main"><Path d={ticketPath(0, mainW, size.h, "left")} /></ClipPath>
            <SvgGradient id="batFade" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0.03" stopColor={c.ticketSky} /><Stop offset="0.27" stopColor={c.ticketSky} stopOpacity={0.82} /><Stop offset="0.66" stopColor={c.ticketSky} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Path d={ticketPath(0, mainW, size.h, "left")} fill={look === "team" ? "url(#team)" : paper} />
          {look === "bat" ? <BatBehind w={mainW} h={size.h} /> : null}
          <Path d={ticketPath(mainW, size.w, size.h, "right")} fill="url(#stub)" />
          <Line x1={mainW + 1} y1={NOTCH + 4} x2={mainW + 1} y2={size.h - NOTCH - 4} stroke="rgba(255,255,255,0.42)" strokeWidth={2} strokeDasharray="5 5" />
          {look === "lines" ? <GroundLines x={mainW} h={size.h} color={c.dark ? "rgba(242,244,247,0.11)" : "rgba(11,15,20,0.11)"} /> : null}
          {/* One fine edge all the way round, notches included, over the photo (owner, 30 Dec 2026: it showed only at the left corners). */}
          <Path d={ticketOutline(size.w, size.h, mainW)} fill="none" stroke={c.ticketEdge} strokeWidth={1} testID="ticket-edge" />
        </Svg>
      ) : null}
      <View style={{ flex: 1, padding: 18, overflow: "hidden", borderTopLeftRadius: 24, borderBottomLeftRadius: 24 }}>
        {mark}
        {title ? <Text maxFontSizeMultiplier={TEXT_SCALE.figure} style={{ color: c.ink, fontFamily: font.medium, fontSize: 23, lineHeight: 26.5, letterSpacing: -0.7 }}>{title}</Text> : null}
        {children ? <View style={{ marginTop: title ? 12 : 0 }}>{children}</View> : null}
      </View>
      <View style={{ width: STUB_W, padding: 12, alignItems: "center", justifyContent: "center" }}>{stub}</View>
    </View>
  );
  if (!onPress) return <View testID={testID} accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} onLongPress={onLongPress ? () => { thunk(); onLongPress(); } : undefined} delayLongPress={380}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID={testID}
      accessibilityActions={onLongPress ? [{ name: "longpress", label: "More actions" }] : undefined}
      onAccessibilityAction={onLongPress ? (e) => { if (e.nativeEvent.actionName === "longpress") onLongPress(); } : undefined}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      {body}
    </Pressable>
  );
}

/** One side of the ticket: rounded on the outside, two notches where it meets the other side. */
function ticketPath(x0: number, x1: number, h: number, side: "left" | "right") {
  const r = 24;
  const n = NOTCH;
  if (side === "left") {
    return `M${x0 + r},0 H${x1 - n} A${n},${n} 0 0 0 ${x1},${n} V${h - n} A${n},${n} 0 0 0 ${x1 - n},${h} H${x0 + r} A${r},${r} 0 0 1 ${x0},${h - r} V${r} A${r},${r} 0 0 1 ${x0 + r},0 Z`;
  }
  return `M${x0 + n},0 H${x1 - r} A${r},${r} 0 0 1 ${x1},${r} V${h - r} A${r},${r} 0 0 1 ${x1 - r},${h} H${x0 + n} A${n},${n} 0 0 0 ${x0},${h - n} V${n} A${n},${n} 0 0 0 ${x0 + n},0 Z`;
}

/** The whole ticket's outline, drawn half a pixel in so no side is cut off. */
function ticketOutline(w: number, h: number, x: number) {
  const i = 0.5;
  const r = 24 - i;
  const n = NOTCH + i;
  return `M${24},${i} H${x - n} A${n},${n} 0 0 0 ${x + n},${i} H${w - 24} A${r},${r} 0 0 1 ${w - i},24 V${h - 24} A${r},${r} 0 0 1 ${w - 24},${h - i} `
    + `H${x + n} A${n},${n} 0 0 0 ${x - n},${h - i} H24 A${r},${r} 0 0 1 ${i},${h - 24} V24 A${r},${r} 0 0 1 24,${i} Z`;
}

/** A cricket ground in fine printed lines in the ticket's lower right (website ground-lines.svg). */
function GroundLines({ x, h, color }: { x: number; h: number; color: string }) {
  const cx = x - 40;
  const cy = h + 30;
  return (
    <>
      <Circle cx={cx} cy={cy} r={120} stroke={color} strokeWidth={1.4} fill="none" />
      <Circle cx={cx} cy={cy} r={78} stroke={color} strokeWidth={1.2} fill="none" />
      <Path d={`M${cx - 6},${cy - 40} h12 v28 h-12 z`} stroke={color} strokeWidth={1.2} fill="none" />
    </>
  );
}

/** Bat and stumps (the crease photo) fading in behind the right of Last Match's ticket, cut to the ticket's own shape. */
function BatBehind({ w, h }: { w: number; h: number }) {
  const c = useColors();
  const x = w - 192;
  return (
    <G clipPath="url(#main)">
      <SvgImage href={photoOf("crease", c)} x={x} y={0} width={232} height={h} preserveAspectRatio="xMidYMid slice" />
      <Rect x={x - 1} y={0} width={234} height={h} fill="url(#batFade)" />
    </G>
  );
}

/** The team's logo, or its initials, large and faint behind the ticket's words. */
export function TeamMark({ initials, logoUrl }: { initials: string; logoUrl?: string | null }) {
  const c = useColors();
  if (logoUrl) return <Image source={{ uri: logoUrl }} style={{ position: "absolute", right: -14, bottom: -18, width: 132, height: 132, borderRadius: 42, opacity: 0.22 }} />;
  return (
    <Text pointerEvents="none" allowFontScaling={false} style={{ position: "absolute", right: -6, bottom: -34, fontSize: 128, lineHeight: 128, fontFamily: font.bold, letterSpacing: -9, color: c.ticketMark }}>
      {initials}
    </Text>
  );
}

/** The stub's three lines: small, big, small ("Mon / 28 / Dec", or "Your share / ₹1,080 / Not paid"). */
export function TicketStub({ top, main, bottom, amount }: { top?: React.ReactNode; main: React.ReactNode; bottom?: React.ReactNode; amount?: boolean }) {
  return (
    <View style={{ alignItems: "center", gap: 2 }}>
      {top ? <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: "rgba(255,255,255,0.85)", fontSize: 13, textAlign: "center" }}>{top}</T> : null}
      <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: "#fff", fontFamily: amount ? font.regular : font.light, fontSize: amount ? 25 : 36, lineHeight: amount ? 27 : 38, letterSpacing: amount ? -1 : -1.4, textAlign: "center", fontVariant: ["tabular-nums"] }}>{main}</T>
      {bottom ? <T maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: "rgba(255,255,255,0.85)", fontSize: 13, textAlign: "center" }}>{bottom}</T> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Sliding glass tabs

/**
 * Two to four choices as sliding glass tabs (website `GlassTabs`): a pressed-in track and a bright lens that slides to the
 * chosen one, with a light tick. No slide with "Reduce motion".
 */
export function GlassTabs<K extends string>({ items, value, onChange, testID, style, kind = "tab" }: {
  /** "radio": a choice (Appearance), not a page of its own. */
  kind?: "tab" | "radio";
  items: { id: K; label: string; count?: number; icon?: React.ReactNode; testID?: string }[]; value: K; onChange: (k: K) => void; testID?: string; style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  const [calm, setCalm] = useState(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setCalm); }, []);
  const i = Math.max(0, items.findIndex((t) => t.id === value));
  const each = w > 0 ? (w - 8) / items.length : 0;
  useEffect(() => {
    if (!each) return;
    const to = 4 + i * each;
    if (!placed.current || calm) { x.setValue(to); placed.current = true; return; }
    Animated.spring(x, { toValue: to, useNativeDriver: true, speed: 14, bounciness: 9 }).start();
  }, [i, each, calm, x]);
  return (
    <View accessibilityRole={kind === "radio" ? "radiogroup" : "tablist"} testID={testID} onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[{ flexDirection: "row", padding: 4, borderRadius: 999, backgroundColor: c.tabs }, c.dark ? { borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" } : styles.tabsInset, style]}>
      {each > 0 ? <Animated.View pointerEvents="none" style={[styles.lens, { width: each, backgroundColor: c.tabsLens, transform: [{ translateX: x }] },
        c.dark ? { borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" } : styles.lensShadow]} /> : null}
      {items.map((t) => {
        const on = t.id === value;
        return (
          <Pressable key={t.id} onPress={() => { if (!on) { tap(); onChange(t.id); } }} accessibilityRole={kind} accessibilityState={{ selected: on }}
            accessibilityLabel={t.count != null ? `${t.label}, ${t.count}` : t.label} testID={t.testID ?? `tab-${t.id}`}
            style={{ flex: 1, minHeight: 44, paddingHorizontal: 6, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            {t.icon ? <View style={{ opacity: on ? 1 : 0.72 }}>{t.icon}</View> : null}
            <Text maxFontSizeMultiplier={TEXT_SCALE.control} numberOfLines={1} style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize", opacity: on ? 1 : 0.72 }}>{t.label}</Text>
            {t.count != null ? <Text maxFontSizeMultiplier={TEXT_SCALE.control} style={{ color: c.muted, fontFamily: font.medium, fontSize: 13 }}>{t.count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Open/close sections

/**
 * An open/close section (website `Fold`). Open: the heading turns black by day (steel at night), the arrow turns, and the section
 * sits in its own rounded box. The section gives the space round its content, so the content adds none of its own (owner, 30 Dec 2026:
 * it was there twice). Keep one open at a time with `useFoldGroup`.
 */
export function Fold({ title, hint, icon, open, onToggle, children, testID, rows = false }: {
  title: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode; testID?: string;
  /** Full-width rows with their own spacing and lines between them: the section adds none. */
  rows?: boolean;
}) {
  const c = useColors();
  const head = (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingLeft: open ? 14 : 16, paddingRight: open ? 10 : 16 }}>
      {icon ? <View style={[styles.iconTile, { backgroundColor: open ? "rgba(255,255,255,0.18)" : c.dark ? "rgba(242,244,247,0.08)" : "rgba(11,15,20,0.08)" }]}>{icon}</View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string"
          ? <T style={{ fontFamily: font.semibold, color: open ? "#fff" : c.ink, textTransform: "capitalize" }}>{titleCase(title)}</T> : title}
        {hint ? <T style={{ fontSize: 14, color: open ? "rgba(255,255,255,0.82)" : c.muted }}>{hint}</T> : null}
      </View>
      <View style={[styles.foldArrow, { backgroundColor: open ? "#fff" : c.dark ? "rgba(242,244,247,0.09)" : "rgba(11,15,20,0.09)",
        transform: [{ rotate: open ? "180deg" : "0deg" }] }]}>
        <ChevronDownIcon size={16} color={open ? "#0c1219" : c.ink} />
      </View>
    </View>
  );
  return (
    <View testID={testID} style={open ? { margin: 8, borderRadius: 20, overflow: "hidden", backgroundColor: c.foldOpen } : null}>
      <Pressable onPress={() => { tap(); onToggle(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID ? `${testID}-head` : undefined}>
        {open ? (
          c.foldBlack
            ? <View style={{ backgroundColor: c.foldBlack }}>{head}</View>
            : <LinearGradient colors={[c.accent1, c.accent2]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }}>{head}</LinearGradient>
        ) : head}
      </Pressable>
      {open ? <View testID={testID ? `${testID}-body` : undefined} style={rows ? { paddingVertical: 4 } : { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 14 }}>{children}</View> : null}
    </View>
  );
}

/** One open section at a time in a group of Folds. */
export function useFoldGroup<K extends string>(initial: K | null = null) {
  const [open, setOpen] = useState<K | null>(initial);
  return useMemo(() => ({
    isOpen: (k: K) => open === k,
    toggle: (k: K) => setOpen((o) => (o === k ? null : k)),
    open: (k: K) => setOpen(k),
  }), [open]);
}

/** An icon in a soft rounded square (Profile rows). */
export function IconTile({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <View style={[styles.iconTile, { backgroundColor: c.dark ? "rgba(242,244,247,0.08)" : "rgba(11,15,20,0.08)" }]}>{children}</View>;
}

/** A quiet line above a list: its name, a thin line, and on the right what helps to read it (website `ListHeading`). */
export function ListHeading({ children, side, testID, style }: { children: React.ReactNode; side?: React.ReactNode; testID?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }, style]}>
      {typeof children === "string" ? <T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold, textTransform: "capitalize" }}>{children}</T> : children}
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
      {side ? <View testID={testID} style={{ flexDirection: "row", alignItems: "center" }}>{side}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flexGrow: 1, marginTop: 0, paddingTop: 24, borderTopLeftRadius: 34, borderTopRightRadius: 34, borderTopWidth: 1, overflow: "hidden" },
  skyBtn: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", boxShadow: GLASS_SHADOW },
  board: { flexDirection: "row", borderRadius: 24, paddingVertical: 9, borderWidth: 1, boxShadow: GLASS_SHADOW },
  ticketShadow: { borderRadius: 24, boxShadow: "0px 8px 16px -4px rgba(24,40,58,0.2)" },
  ticketShadowDark: { borderRadius: 24, boxShadow: "0px 10px 18px -6px rgba(0,0,0,0.7)" },
  tabsInset: { borderWidth: 1, borderColor: "rgba(20,45,70,0.07)" },
  lens: { position: "absolute", left: 0, top: 4, bottom: 4, borderRadius: 999 },
  lensShadow: { shadowColor: "#14283c", shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  foldArrow: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  iconTile: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});

// ---------------------------------------------------------------------------
// A form or short page under a photo (website `PhotoPage`)

const PAGE_PHOTOS = {
  coin: { photo: "coin", height: 92.31, room: 85, space: [84, 153] },
  aerial: { photo: "aerial", height: 153.85, room: 108, space: [107, 141] },
  /** The same ground from above, cut shorter: for a longer form. */
  "aerial-short": { photo: "aerial", height: 153.85, room: 84, space: [83, 141] },
  /** Shorter still: Welcome, email check, join link. */
  "aerial-low": { photo: "aerial", height: 153.85, room: 68, space: [66, 141] },
  stumps: { photo: "stumps", height: 110.26, room: 100, space: [100, 141] },
  rope: { photo: "rope", height: 92.31, room: 72, space: [72, 141] },
} as const;
export type PagePhoto = keyof typeof PAGE_PHOTOS;

/**
 * The top of a form or short page (New Match, Edit Match, Start a Team, Welcome): back arrow if there's somewhere to go back to, a
 * line or a label in capitals, the heading; then the rest on the sheet. `grass` ends it on the grass. Put it inside the screen.
 */
export function PhotoPage({ photo, back, backTo, label, line, title, actions, grass, children }: {
  photo: PagePhoto; back?: boolean; backTo?: string; label?: string; line?: React.ReactNode; title: React.ReactNode;
  actions?: React.ReactNode; grass?: boolean; children: React.ReactNode;
}) {
  const p = PAGE_PHOTOS[photo];
  return (
    <Ground photo={p.photo} height={p.height} room={p.room} soft={photo === "rope"} top={
      <GroundHead back={back} backTo={backTo} actions={actions} space={[p.space[0], p.space[1]]}>
        <View style={{ paddingTop: 14 }}>
          {label ? <PhotoLabel>{label}</PhotoLabel> : line ? <PhotoLine>{line}</PhotoLine> : null}
          <PhotoTitle>{title}</PhotoTitle>
        </View>
      </GroundHead>
    }>
      <GroundSheet grass={grass}>{children}</GroundSheet>
    </Ground>
  );
}

/** The top of a calm page without a photo (website `PlainPage`): a label in capitals or a line as written, then the name. */
export function PlainHead({ back, backTo, label, line, title, bell }: {
  back?: boolean; backTo?: string; label?: string; line?: React.ReactNode; title: string; bell?: React.ReactNode;
}) {
  return (
    <View style={{ paddingBottom: 24 }}>
      <GroundHead back={back} backTo={backTo} bell={bell} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}>
          {label ? <PhotoLabel>{label}</PhotoLabel> : line ? <PhotoLine>{line}</PhotoLine> : null}
          <PhotoTitle>{title}</PhotoTitle>
        </View>
      </GroundHead>
    </View>
  );
}

/** Add a Cost and Edit Cost (website `CostPage`): no photo, the name beside the back arrow, so the number pad fits on one screen. */
export function CostHead({ title, team, backTo }: { title: string; team: string; backTo?: string }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14 }}>
      <View style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackSky fallback={backTo} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 18, lineHeight: 22 }}>{title}</Text>
          <T style={{ color: c.muted, fontSize: 14, fontFamily: font.medium, lineHeight: 18 }}>{team}</T>
        </View>
      </View>
    </View>
  );
}
