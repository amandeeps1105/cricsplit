import * as Clipboard from "expo-clipboard";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { useRef, useState } from "react";
import { Platform, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { captureRef } from "react-native-view-shot";
import { formatRupees } from "@shared/money/split";
import { upiLink, type UpiPayment } from "@shared/upi";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Button, Hint, SmallButton, T } from "./pavilion";

/*
 * Paying by QR (src/components/PayByQr.tsx; owner, 28 Nov 2026). Every UPI app refuses a payment
 * another app starts to a personal UPI ID ("You've exceeded the bank limit"), so the app never
 * opens a UPI app. The player saves this QR code to his photos and scans it from the gallery in
 * his own UPI app: the amount and reference fill in by themselves.
 */

const INK = "#0b0f14";

/** Saves a picture of the QR (with its caption) to Photos. Only asks to add photos, never to read them. */
async function saveToPhotos(view: Parameters<typeof captureRef>[0]) {
  const perm = await requestPermissionsAsync(true, ["photo"]);
  if (!perm.granted) return "denied" as const;
  const uri = await captureRef(view, { format: "png", quality: 1, result: "tmpfile" });
  await Asset.create(uri);
  return "yes" as const;
}

export function PayByQr({ payment, payTo, compactLabel, onSaved }: {
  payment: UpiPayment;
  /** First name of who gets the money, for the caption. */
  payTo: string;
  /** Start folded behind one button (lists of people to pay back). */
  compactLabel?: string;
  /** The player saved the QR. */
  onSaved?: () => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(!compactLabel);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<"yes" | "no" | "denied" | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const picture = useRef<React.ComponentRef<typeof View>>(null);
  const ready = payment.amountPaise > 0;
  const small = !!compactLabel;
  const ios = Platform.OS === "ios";
  const caption = `${formatRupees(payment.amountPaise)} to ${payTo}`;

  async function save() {
    if (!picture.current) return;
    setBusy(true);
    try {
      const r = await saveToPhotos(picture.current);
      setSaved(r);
      if (r === "yes") onSaved?.();
    } catch {
      setSaved("no");
    }
    setBusy(false);
  }
  async function copy() {
    const ok = await Clipboard.setStringAsync(payment.upiId).catch(() => false);
    setCopied(ok ? "yes" : "no");
    setTimeout(() => setCopied(null), 3000);
  }

  if (!open) return <SmallButton primary title={compactLabel ?? ""} onPress={() => setOpen(true)} testID="pay-qr-open" />;

  const saveLabel = saved === "yes" ? "Saved. Now scan it in your UPI app"
    : saved === "denied" ? "Allow CricSplit to add photos, or take a screenshot"
    : saved === "no" ? "Couldn't save. Take a screenshot instead"
    : ios ? "Save QR to Photos" : "Save QR to gallery";
  const copyLabel = copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Or copy the UPI ID";
  const size = small ? 168 : 216;

  return (
    <View style={{ marginTop: small ? 0 : 16, width: "100%", gap: 10 }} testID="pay-qr">
      <View style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16, alignItems: "center" }}>
        {!ready ? (
          <Hint>Enter the amount first.</Hint>
        ) : (
          // The saved picture: white, with the caption under the code so it's easy to find among photos.
          <View ref={picture} collapsable={false} testID="pay-qr-picture" accessible accessibilityRole="image"
            accessibilityLabel={`UPI QR code: ${caption}`}
            style={{ backgroundColor: "#ffffff", borderRadius: 12, padding: 12, alignItems: "center" }}>
            <QRCode value={upiLink(payment)} size={size} color={INK} backgroundColor="#ffffff" ecl="M" quietZone={4} />
            <T style={{ color: INK, fontFamily: font.semibold, fontSize: small ? 14 : 16, marginTop: 8 }}>{caption}</T>
            {payment.payRef ? <T style={{ color: INK, fontFamily: font.mono, fontSize: 13, letterSpacing: 1 }}>{payment.payRef}</T> : null}
          </View>
        )}
        <View style={{ marginTop: 12, gap: 4, alignSelf: "stretch" }} accessibilityLabel="How to pay with the QR code">
          {[
            "Save the QR code.",
            "In Google Pay, PhonePe, Paytm or any UPI app, tap Scan, then the gallery icon, and pick it.",
            `The amount${payment.payRef ? " and reference" : ""} fill in by themselves. Pay with your PIN.`,
          ].map((s, i) => (
            <T key={i} style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
              <T style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14 }}>{`${i + 1}. `}</T>{s}
            </T>
          ))}
        </View>
      </View>
      {ready && (small
        ? <SmallButton primary title={saveLabel} busy={busy} disabled={busy} onPress={() => void save()} testID="save-qr" />
        : <Button title={saveLabel} busyTitle="Saving…" busy={busy} onPress={() => void save()} testID="save-qr" />)}
      {small
        ? <SmallButton title={copyLabel} onPress={() => void copy()} testID="copy-upi" />
        : <Button variant="ghost" title={copyLabel} onPress={() => void copy()} testID="copy-upi" />}
    </View>
  );
}
