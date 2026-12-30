import * as Clipboard from "expo-clipboard";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { captureRef } from "react-native-view-shot";
import { formatRupees } from "@shared/money/split";
import { upiLink, type UpiPayment } from "@shared/upi";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useQrScreen } from "@/lib/native";
import { Ticket, TicketStub } from "./ground";
import { Button, Hint, SmallButton, T } from "./pavilion";
import { Press } from "./Press";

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

export function PayByQr({ payment, payTo, compactLabel, onSaved, ticket }: {
  payment: UpiPayment;
  /** The Pay screen's look (website, Under Lights): the code on a ticket with the amount on its stub, the masked UPI ID under it,
      and the next step's button beside Save QR. */
  ticket?: { upiMasked: string | null; role: string; next: React.ReactNode };
  /** First name of who gets the money, for the caption. */
  payTo: string;
  /** Start folded behind one button (lists of people to pay back). */
  compactLabel?: string;
  /** The player saved the QR. */
  onSaved?: () => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(!compactLabel);
  // Full brightness and no sleeping while the code shows, so another phone scans it first time (0.6.0).
  useQrScreen(open);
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

  const steps = [
    "Save the QR code.",
    "In Google Pay, PhonePe, Paytm or any UPI app, tap Scan, then the gallery icon, and pick it.",
    `The amount${payment.payRef ? " and reference" : ""} fill in by themselves. Pay with your PIN, then come back here.`,
  ];
  if (ticket) {
    const onStub = formatRupees(payment.amountPaise);
    return (
      <View style={{ width: "100%" }} testID="pay-qr">
        <Ticket minHeight={200} stub={
          <View style={{ alignItems: "center" }}>
            <TicketStub amount top="Amount" main={onStub} />
            {payment.payRef ? (
              <View style={{ marginTop: 14, alignItems: "center" }} testID="pay-ref">
                <T style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>Reference</T>
                <T style={{ color: "#fff", fontSize: 14, fontFamily: font.semibold, fontVariant: ["tabular-nums"] }}>{payment.payRef}</T>
              </View>
            ) : null}
          </View>
        }>
          {!ready ? <T style={{ minHeight: 176, textAlign: "center", textAlignVertical: "center", color: c.muted, paddingTop: 70 }}>Enter the amount first.</T> : (
            // Always black on white, so every UPI app can read it. The saved picture also has the amount and reference under the code.
            <View ref={picture} collapsable={false} testID="pay-qr-picture" accessible accessibilityRole="image" accessibilityLabel={`UPI QR code: ${caption}`}
              style={{ alignSelf: "center", backgroundColor: "#ffffff", borderRadius: 18, padding: 10, alignItems: "center" }}>
              <QRCode value={upiLink(payment)} size={176} color={INK} backgroundColor="#ffffff" ecl="M" quietZone={4} />
              <T style={{ color: INK, fontFamily: font.semibold, fontSize: 14, marginTop: 4 }}>{caption}</T>
              {payment.payRef ? <T style={{ color: INK, fontFamily: font.mono, fontSize: 12, letterSpacing: 1 }}>{payment.payRef}</T> : null}
            </View>
          )}
        </Ticket>
        <View style={{ marginTop: 12, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 8 }}>
          <T style={{ flex: 1, minWidth: 0, color: c.muted, fontSize: 15 }}>{ticket.role}&apos;s UPI ID <T style={{ fontSize: 15, fontFamily: font.semibold }}>{ticket.upiMasked}</T></T>
          <Press onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Copy the UPI ID"}
            hitSlop={8} testID="copy-upi" style={{ minHeight: 44, justifyContent: "center" }}>
            <T style={{ color: c.muted, fontSize: 15, fontFamily: font.semibold, textDecorationLine: "underline" }}>{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy"}</T>
          </Press>
        </View>
        <View style={{ marginHorizontal: 8, marginTop: 6, marginBottom: 16, gap: 7 }} accessibilityLabel="How to pay with the QR code">
          {steps.map((x, i) => <T key={i} style={{ color: c.muted, fontSize: 15 }}>{`${i + 1}. ${x}`}</T>)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {ready ? (
            <Pressable onPress={() => void save()} disabled={busy} accessibilityRole="button" accessibilityLabel={saveLabel} testID="save-qr"
              style={({ pressed }) => ({ minHeight: 56, paddingHorizontal: 24, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card,
                alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
              <T style={{ fontFamily: font.bold, fontSize: 17 }}>{saved === "yes" ? "Saved" : "Save QR"}</T>
            </Pressable>
          ) : null}
          {ticket.next}
        </View>
        {saved ? <Hint style={{ marginTop: 8, textAlign: "center" }} testID="save-status">{`${saveLabel}.`}</Hint> : null}
      </View>
    );
  }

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
          {steps.map((s, i) => (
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
