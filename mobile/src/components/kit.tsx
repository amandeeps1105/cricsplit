import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator, Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColors, type Palette } from "@/theme/colors";
import { font } from "@/theme/fonts";

/**
 * Screen pieces for the signed-in app, in the website's look: the dark card,
 * chips, avatars, team badges, section titles, list rows and a pull-to-refresh
 * screen. Everything has a label for TalkBack / VoiceOver.
 */

export type IconName = React.ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const c = useColors();
  return <Ionicons name={name} size={size} color={color ?? c.ink} />;
}

/** A scrolling screen with pull-to-refresh. `header` sits above the scroll. */
export function RefreshScreen({ children, onRefresh, header, testID }: {
  children: React.ReactNode; onRefresh: () => Promise<unknown>; header?: React.ReactNode; testID?: string;
}) {
  const c = useColors();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.chalk }} edges={["left", "right"]} testID={testID}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.muted} onRefresh={async () => {
          setRefreshing(true);
          try { await onRefresh(); } finally { setRefreshing(false); }
        }} />}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** While a screen's data loads, or if it failed. */
export function Loading({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12, backgroundColor: c.chalk }}>
      {error ? (
        <>
          <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16, textAlign: "center" }}>
            Couldn't load this. Check your internet connection.
          </Text>
          {onRetry && <SmallButton title="Try again" onPress={onRetry} />}
        </>
      ) : (
        <ActivityIndicator color={c.muted} accessibilityLabel="Loading" />
      )}
    </View>
  );
}

/** A screen title bar: back button, title, and something on the right (the bell, a button). */
export function TopBar({ title, eyebrow, back, right }: { title: string; eyebrow?: string; back?: boolean; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 56 }}>
      {back && (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} accessibilityRole="button"
          accessibilityLabel="Back" hitSlop={8} style={styles.round}>
          <Icon name="chevron-back" size={22} />
        </Pressable>
      )}
      <View style={{ flex: 1, paddingHorizontal: back ? 0 : 4 }}>
        {eyebrow ? <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12, letterSpacing: 0.5, textTransform: "uppercase" }} numberOfLines={1}>{eyebrow}</Text> : null}
        <Text accessibilityRole="header" numberOfLines={1} style={{ color: c.ink, fontFamily: font.heavy, fontSize: 24 }}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

/** The dark card at the top of Home, a team and Profile (the website's "HeroCard"). */
export function DarkCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: "#0c1016", borderRadius: 28, padding: 20, gap: 10 }, style]}>{children}</View>;
}

/** Text on the dark card. */
export const dark = { text: "#f2f4f7", muted: "#a8b0bb", line: "rgba(255,255,255,0.12)", green: "#46d394", owe: "#ff7d72", gold: "#f3c266" };

export function Label({ children, color }: { children: React.ReactNode; color?: string }) {
  const c = useColors();
  return <Text style={{ color: color ?? c.muted, fontFamily: font.semibold, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" }}>{children}</Text>;
}

type Tone = "neutral" | "gold" | "green" | "red";
function toneColors(c: Palette, tone: Tone) {
  return {
    neutral: { bg: c.wash, fg: c.muted },
    gold: { bg: c.goldSoft, fg: c.goldInk },
    green: { bg: c.turf, fg: c.pitch },
    red: { bg: c.ballSoft, fg: c.owe },
  }[tone];
}

export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: Tone }) {
  const c = useColors();
  const t = toneColors(c, tone);
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={{ color: t.fg, fontFamily: font.bold, fontSize: 12 }}>{children}</Text>
    </View>
  );
}

const AVATAR_COLORS = ["#0a7a4d", "#1f8a7e", "#875700", "#c9531c", "#5b6573", "#3b5bdb"];
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}
function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  if (src) {
    return <Image source={{ uri: src }} accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(name), alignItems: "center", justifyContent: "center" }}>
      <Text allowFontScaling={false} style={{ color: "#fff", fontFamily: font.bold, fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

export function TeamBadge({ name, logoUrl, size = 44 }: { name: string; logoUrl?: string | null; size?: number }) {
  if (logoUrl) {
    return <Image source={{ uri: logoUrl }} accessibilityLabel={`${name} logo`} style={{ width: size, height: size, borderRadius: size * 0.3 }} />;
  }
  return (
    <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: colorFor(name), alignItems: "center", justifyContent: "center" }}>
      <Text allowFontScaling={false} style={{ color: "#fff", fontFamily: font.heavy, fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 14 }}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.bold, fontSize: 20 }}>{children}</Text>
      {right}
    </View>
  );
}

/** A white rounded card holding rows with lines between them. */
export function ListCard({ children, label }: { children: React.ReactNode; label?: string }) {
  const c = useColors();
  return (
    <View accessibilityLabel={label} style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, overflow: "hidden" }}>
      {children}
    </View>
  );
}

/** One tappable row: something on the left, title and subtitle, something on the right, a chevron. */
export function Row({ left, title, subtitle, right, onPress, chevron = !!onPress, first, testID, children }: {
  left?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode;
  onPress?: () => void; chevron?: boolean; first?: boolean; testID?: string; children?: React.ReactNode;
}) {
  const c = useColors();
  const body = (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12, minHeight: 64, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.line, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {left}
        <View style={{ flex: 1, gap: 3 }}>
          {typeof title === "string" ? <Text numberOfLines={2} style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{title}</Text> : title}
          {typeof subtitle === "string" ? <Text numberOfLines={2} style={{ color: c.muted, fontFamily: font.regular, fontSize: 13 }}>{subtitle}</Text> : subtitle}
        </View>
        {right}
        {chevron && <Icon name="chevron-forward" size={18} color={c.muted} />}
      </View>
      {children}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {body}
    </Pressable>
  );
}

export function Money({ paise, tone, size = 17 }: { paise: string; tone?: "owe" | "pitch" | "muted"; size?: number }) {
  const c = useColors();
  const color = tone === "owe" ? c.owe : tone === "pitch" ? c.pitch : tone === "muted" ? c.muted : c.ink;
  return <Text style={{ color, fontFamily: font.bold, fontSize: size }}>{paise}</Text>;
}

export function SmallButton({ title, onPress, primary, danger, disabled, busy, testID }: {
  title: string; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean; busy?: boolean; testID?: string;
}) {
  const c = useColors();
  const off = disabled || busy;
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!busy }}
      testID={testID} style={({ pressed }) => [{
        minHeight: 44, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6,
        backgroundColor: primary ? c.cta : c.card, borderWidth: primary ? 0 : 1, borderColor: c.line, opacity: off ? 0.55 : pressed ? 0.8 : 1,
      }]}>
      {busy && <ActivityIndicator size="small" color={primary ? c.ctaInk : c.ink} />}
      <Text style={{ color: primary ? c.ctaInk : danger ? c.owe : c.ink, fontFamily: font.bold, fontSize: 14 }}>{title}</Text>
    </Pressable>
  );
}

/**
 * A button that asks first (the website's ConfirmSubmit): `question` in a dialog
 * with Cancel and `confirmLabel`; then runs `run` and shows its error, if any.
 */
export function ConfirmButton({ title, confirmLabel, question, run, danger, primary, testID }: {
  title: string; confirmLabel: string; question: string; run: () => Promise<{ error?: string }>;
  danger?: boolean; primary?: boolean; testID?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <SmallButton title={title} danger={danger} primary={primary} busy={busy} testID={testID} onPress={() =>
      Alert.alert(title, question, [
        { text: "Cancel", style: "cancel" },
        { text: confirmLabel, style: danger ? "destructive" : "default", onPress: async () => {
          setBusy(true);
          const r = await run();
          setBusy(false);
          if (r.error) Alert.alert("Couldn't do that", r.error);
        } },
      ])} />
  );
}

/** An on/off row (the website's switch buttons). */
export function SwitchRow({ title, hint, value, onChange, testID }: {
  title: string; hint: string; value: boolean; onChange: (on: boolean) => Promise<void>; testID?: string;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{title}</Text>
        <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 13 }}>{hint}</Text>
      </View>
      <Switch value={value} disabled={busy} accessibilityLabel={title} testID={testID}
        trackColor={{ true: c.pitch, false: c.line }} thumbColor="#ffffff"
        onValueChange={async (on) => { setBusy(true); try { await onChange(on); } finally { setBusy(false); } }} />
    </View>
  );
}

/** A small rounded icon button with an optional red count (shortcuts, the bell). */
export function IconButton({ icon, label, onPress, count, testID }: {
  icon: IconName; label: string; onPress: () => void; count?: string | null; testID?: string;
}) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} testID={testID}
      style={({ pressed }) => [styles.round, { backgroundColor: c.card, borderColor: c.line, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name={icon} size={21} />
      {count ? (
        <View style={{ position: "absolute", top: 2, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: "#c9392d", alignItems: "center", justifyContent: "center" }}>
          <Text allowFontScaling={false} style={{ color: "#fff", fontFamily: font.bold, fontSize: 10 }} testID={testID ? `${testID}-count` : undefined}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A coloured note box (In Review, success, a warning). */
export function NoteBox({ children, tone = "gold", onPress, testID }: { children: React.ReactNode; tone?: Tone; onPress?: () => void; testID?: string }) {
  const c = useColors();
  const t = toneColors(c, tone);
  const box = (
    <View style={{ backgroundColor: t.bg, borderRadius: 20, padding: 14, flexDirection: "row", gap: 10, alignItems: "center" }}>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Text style={{ color: t.fg, fontFamily: font.medium, fontSize: 15, lineHeight: 21 }}>{children}</Text> : children}</View>
      {onPress && <Icon name="chevron-forward" size={18} color={t.fg} />}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" testID={testID}>{box}</Pressable> : <View testID={testID}>{box}</View>;
}

export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, borderRadius: 24, padding: 20, gap: 6 }}>
      <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 17 }}>{title}</Text>
      <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth, borderColor: "transparent" },
});
