import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as IntentLauncher from "expo-intent-launcher";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { appPayLink, appsFor, upiLink, UPI_APPS, type PayApp, type UpiPayment } from "@shared/upi";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CheckIcon } from "./icons";
import { Note, SmallButton } from "./pavilion";

const LAST_APP = "cs-upi-app";
const platform = Platform.OS === "ios" ? "ios" : "android";

/** Opens one UPI app with the payment filled in; false if it isn't on this phone. */
async function openApp(app: PayApp, payment: UpiPayment) {
  try {
    if (app === "other_upi") {
      await Linking.openURL(upiLink(payment));
      return true;
    }
    if (Platform.OS === "android") {
      const pkg = UPI_APPS.find((a) => a.id === app)?.android;
      // Name the app, so the phone's default UPI app (often WhatsApp) doesn't take over.
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", { data: upiLink(payment), packageName: pkg });
      return true;
    }
    await Linking.openURL(appPayLink(app, platform, payment));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pay by UPI (src/components/UpiApps.tsx): one button per app, remembers the last app
 * on this phone, says so if an app didn't open, and copies the UPI ID without showing it.
 */
export function UpiApps({ payment, compactLabel, onPick }: { payment: UpiPayment; compactLabel?: string; onPick?: (app: PayApp) => void }) {
  const c = useColors();
  const [last, setLast] = useState<PayApp | null>(null);
  const [open, setOpen] = useState(!compactLabel);
  const [missing, setMissing] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const ready = payment.amountPaise > 0;
  useEffect(() => { AsyncStorage.getItem(LAST_APP).then((v) => setLast(v as PayApp | null)).catch(() => {}); }, []);

  const apps = appsFor(platform);
  const ordered = last ? [...apps.filter((a) => a.id === last), ...apps.filter((a) => a.id !== last)] : apps;

  async function pick(app: PayApp, label: string) {
    setLast(app);
    setMissing(null);
    void AsyncStorage.setItem(LAST_APP, app).catch(() => {});
    onPick?.(app);
    if (!(await openApp(app, payment))) setMissing(label);
  }
  async function copy() {
    const ok = await Clipboard.setStringAsync(payment.upiId).catch(() => false);
    setCopied(ok ? "yes" : "no");
    setTimeout(() => setCopied(null), 3000);
  }
  const copyLabel = copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Copy UPI ID";

  if (compactLabel && !open) return <SmallButton primary title={compactLabel} onPress={() => setOpen(true)} />;

  if (compactLabel) {
    return (
      <View style={{ width: "100%", gap: 8 }}>
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12 }}>Pay with</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ordered.map((a) => <SmallButton key={a.id} primary={a.id === last} title={a.label} disabled={!ready} onPress={() => void pick(a.id, a.label)} />)}
          <SmallButton title="Other UPI app" disabled={!ready} onPress={() => void pick("other_upi", "Your UPI app")} />
          <SmallButton title={copyLabel} onPress={() => void copy()} />
        </View>
        {missing && <Note>{`${missing} didn't open? It may not be on this phone. Try another app, or copy the UPI ID and pay in any UPI app.`}</Note>}
      </View>
    );
  }

  // Even rows: iPhone shows 4 apps (2 x 2); Android shows 5 plus "Other UPI app" (3 x 2).
  const cols = ordered.length === 4 ? 2 : 3;
  const otherInGrid = ordered.length % 3 === 2;
  const tile = (key: string, label: string, onPress: () => void, isLast: boolean, initials?: string) => (
    <Pressable key={key} onPress={onPress} disabled={!ready} accessibilityRole="button" accessibilityLabel={label} testID={`upi-${key}`}
      style={({ pressed }) => ({ width: `${100 / cols - 2}%`, minHeight: initials ? 88 : 64, borderRadius: 16, borderWidth: isLast ? 2 : 1, borderColor: isLast ? c.ink : c.line,
        backgroundColor: c.card, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6, opacity: ready ? 1 : 0.6, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {initials ? (
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.wash, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 15 }}>{initials}</Text>
        </View>
      ) : null}
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 13, textAlign: "center" }}>{label}</Text>
      {isLast && (
        <View style={{ position: "absolute", right: -6, top: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}
          accessibilityLabel="Last used">
          <CheckIcon size={11} strokeWidth={3.2} color={c.ctaInk} />
        </View>
      )}
    </Pressable>
  );
  const initialsOf = (label: string) => (label.split(/\s+/).length > 1 ? label.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() : label.slice(0, 2));
  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Pay with</Text>
      <View accessibilityLabel="Pay with" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
        {ordered.map((a) => tile(a.id, a.label, () => void pick(a.id, a.label), a.id === last, initialsOf(a.label)))}
        {otherInGrid && tile("other_upi", "Other UPI app", () => void pick("other_upi", "Your UPI app"), false)}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {!otherInGrid && <View style={{ flex: 1 }}><SmallButton title="Other UPI app" disabled={!ready} onPress={() => void pick("other_upi", "Your UPI app")} /></View>}
        <Pressable onPress={() => void copy()} accessibilityRole="button" testID="copy-upi"
          style={{ flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{copyLabel}</Text>
        </Pressable>
      </View>
      {missing && <Note>{`${missing} didn't open? It may not be on this phone. Try another app, or copy the UPI ID and pay in any UPI app.`}</Note>}
    </View>
  );
}
