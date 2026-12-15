import { useEffect, useState } from "react";
import { View } from "react-native";
import { APP_INFO } from "@shared/app";
import { formatPhone } from "@shared/format";
import { checkConfirmCode, sendConfirmCode } from "@/lib/actions";
import { useBotCheck } from "./BotCheck";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Button, ErrorText, Field, Hint, T } from "./pavilion";

/** A WhatsApp code to your own number, before something sensitive (src/components/ConfirmItsYou.tsx). */
export function ConfirmItsYou({ phone, onConfirmed, title = "Confirm it's you", codeLabel = "Enter the code to change your UPI ID" }: {
  phone: string | null; onConfirmed: () => void; title?: string; codeLabel?: string;
}) {
  const c = useColors();
  const digits = (phone ?? "").replace(/\D/g, "");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // The same bot check as the login screen (4p): each code asked for needs a fresh answer.
  const botCheck = useBotCheck();
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send() {
    setBusy(true);
    setError(null);
    const r = await sendConfirmCode(digits, await botCheck.getToken());
    setBusy(false);
    if (r.error) return setError(r.error);
    setSent(true);
    setCode("");
    setResendIn(30);
  }
  async function check() {
    setBusy(true);
    setError(null);
    const r = await checkConfirmCode(digits, code);
    setBusy(false);
    if (r.error) return setError(r.error);
    onConfirmed();
  }

  if (!digits) {
    return <Hint>Add a mobile number on the website first: a WhatsApp code confirms it's you.</Hint>;
  }
  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 14, gap: 10 }} testID="confirm-its-you">
      <T style={{ fontFamily: font.semibold, fontSize: 16 }}>{title}</T>
      {!sent ? (
        <>
          <Hint>
            We'll send a code on WhatsApp to your registered number, {formatPhone(digits)}. It comes from {APP_INFO.name} ({APP_INFO.whatsappNumber}), the
            same as when you log in.
          </Hint>
          {botCheck.element}
          <ErrorText>{error}</ErrorText>
          <Button variant="ghost" title="Send code on WhatsApp" busyTitle="Sending…" busy={busy} onPress={send} testID="confirm-send" />
        </>
      ) : (
        <>
          <Field label={codeLabel} value={code} onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad" maxLength={6} placeholder="••••••" textContentType="oneTimeCode" autoComplete="sms-otp" testID="confirm-code"
            style={{ textAlign: "center", fontSize: 24, letterSpacing: 8 }} />
          {botCheck.element}
          <ErrorText>{error}</ErrorText>
          <Button title="Confirm" busyTitle="Checking…" busy={busy} disabled={code.length !== 6} onPress={check} testID="confirm-check" />
          <Button variant="link" title={resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"} disabled={busy || resendIn > 0} onPress={send} />
        </>
      )}
    </View>
  );
}
