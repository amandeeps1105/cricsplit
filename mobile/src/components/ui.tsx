import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BETA_STRIP, GRADE_COLORS, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { IS_BETA } from "@/lib/config";

/**
 * The app's building blocks, in CricSplit's look. Everything grows with the
 * phone's font size, touch targets are at least 48 points, and each control has
 * a label for TalkBack / VoiceOver.
 */

/** "Beta: test data only" strip, on every screen of the Beta app (as on beta.cricsplit.com). */
export function BetaStrip() {
  if (!IS_BETA) return null;
  return (
    <View style={{ backgroundColor: BETA_STRIP.background, paddingVertical: 4, paddingHorizontal: 12 }} accessibilityRole="text">
      <Text style={{ color: BETA_STRIP.text, fontFamily: font.bold, fontSize: 12, textAlign: "center" }}>
        Beta: test data only. Real matches go on cricsplit.com
      </Text>
    </View>
  );
}

/** A full screen: safe area, scrolls, and moves up out of the keyboard's way. */
export function Screen({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.chalk }} edges={["left", "right", "bottom"]} testID={testID}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>{children}</View>;
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>{children}</Text>;
}

export function Title({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.heavy, fontSize: 30, lineHeight: 36 }}>{children}</Text>;
}

export function Body({ children, muted, style, ...rest }: TextProps & { muted?: boolean }) {
  const c = useColors();
  return (
    <Text {...rest} style={[{ color: muted ? c.muted : c.ink, fontFamily: font.regular, fontSize: 16, lineHeight: 23 }, style]}>
      {children}
    </Text>
  );
}

export function Strong({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontFamily: font.bold }}>{children}</Text>;
}

export function Hint({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20 }}>{children}</Text>;
}

export function ErrorText({ children }: { children: string | null | undefined }) {
  const c = useColors();
  if (!children) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="form-error"
      style={{ color: c.owe, backgroundColor: c.ballSoft, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, padding: 12, borderRadius: 16, overflow: "hidden" }}>
      {children}
    </Text>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <Text style={{ color: c.pitch, backgroundColor: c.turf, fontFamily: font.medium, fontSize: 15, lineHeight: 21, padding: 12, borderRadius: 16, overflow: "hidden" }}>
      {children}
    </Text>
  );
}

export function Button({
  title, busyTitle, onPress, busy, disabled, variant = "primary", testID,
}: {
  title: string; busyTitle?: string; onPress: () => void; busy?: boolean; disabled?: boolean;
  variant?: "primary" | "ghost" | "link"; testID?: string;
}) {
  const c = useColors();
  const off = disabled || busy;
  const label = busy && busyTitle ? busyTitle : title;
  if (variant === "link") {
    return (
      <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }}
        hitSlop={12} testID={testID} style={{ minHeight: 48, justifyContent: "center" }}>
        <Text style={{ color: off ? c.faint : c.ink, fontFamily: font.semibold, fontSize: 15, textDecorationLine: off ? "none" : "underline" }}>{label}</Text>
      </Pressable>
    );
  }
  const primary = variant === "primary";
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }} testID={testID}
      style={({ pressed }) => [
        styles.button,
        primary ? { backgroundColor: c.cta } : { backgroundColor: "transparent", borderWidth: 1, borderColor: c.line },
        { opacity: off ? 0.55 : pressed ? 0.85 : 1 },
      ]}>
      {busy && <ActivityIndicator color={primary ? c.ctaInk : c.ink} style={{ marginRight: 8 }} />}
      <Text style={{ color: primary ? c.ctaInk : c.ink, fontFamily: font.bold, fontSize: 17 }}>{label}</Text>
    </Pressable>
  );
}

export type TextInputRef = React.ComponentRef<typeof TextInput>;

export function Field({ label, prefix, optional, style, inputRef, ...input }:
  TextInputProps & { label: string; prefix?: string; optional?: boolean; inputRef?: React.Ref<TextInputRef> }) {
    const c = useColors();
    return (
      <View style={{ gap: 6 }}>
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>
          {label}{optional ? <Text style={{ fontFamily: font.regular }}> (optional)</Text> : null}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {prefix ? (
            <View style={[styles.prefix, { borderColor: c.line, backgroundColor: c.wash }]}>
              <Text style={{ color: c.muted, fontFamily: font.medium, fontSize: 17 }}>{prefix}</Text>
            </View>
          ) : null}
          <TextInput ref={inputRef} accessibilityLabel={label} placeholderTextColor={c.faint} {...input}
            style={[styles.input, { borderColor: c.line, backgroundColor: c.card, color: c.ink }, style]} />
        </View>
      </View>
    );
}

/** Form (A+ to E) as a letter disc; "New" when there's no history yet (as on the website). */
export function GradeBadge({ grade, size = 44 }: { grade: string | null; size?: number }) {
  const c = useColors();
  const colors = grade ? GRADE_COLORS[grade] : null;
  return (
    <View accessibilityRole="image" accessibilityLabel={grade ? `Form ${grade}` : "New, no history yet"} testID="grade-badge"
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center",
        backgroundColor: colors?.bg ?? c.wash }}>
      <Text allowFontScaling={false}
        style={{ color: colors?.fg ?? c.muted, fontFamily: font.bold, fontSize: size * (!grade ? 0.3 : grade === "A+" ? 0.38 : 0.48) }}>
        {grade ?? "New"}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: 20, paddingTop: 28, gap: 18, flexGrow: 1 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 28, padding: 20, gap: 16 },
  button: { minHeight: 54, borderRadius: 18, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minHeight: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 18, fontFamily: font.medium },
  prefix: { minHeight: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, justifyContent: "center" },
});
