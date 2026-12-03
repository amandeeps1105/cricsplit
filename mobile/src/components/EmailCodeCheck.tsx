import { useEffect, useState } from "react";
import { View } from "react-native";
import { APP_INFO } from "@shared/app";
import { checkMyEmailCode, sendMyEmailCode } from "@/lib/actions";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Button, ErrorText, Field, Hint, T } from "./pavilion";

const RESEND_SECONDS = 60;

/**
 * A 6-digit code sent to the account's own email (src/components/EmailCodeCheck.tsx): before a
 * number unused for 6 months can be used again, and on each new admin login. The database decides
 * who needs it and checks the code.
 */
export function EmailCodeCheck({ email, title, intro, onDone }: {
  /** Masked, e.g. "am•••@gmail.com". */
  email: string | null;
  title: string;
  intro: string;
  onDone: () => void | Promise<void>;
}) {
  const c = useColors();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send() {
    setBusy(true);
    setError(null);
    const r = await sendMyEmailCode();
    setBusy(false);
    if (r.error) return setError(r.error);
    setSent(true);
    setCode("");
    setResendIn(RESEND_SECONDS);
  }

  async function check() {
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from the email.");
    setBusy(true);
    setError(null);
    const r = await checkMyEmailCode(code);
    if (r.error) {
      setBusy(false);
      return setError(r.error);
    }
    await onDone();
    setBusy(false);
  }

  return (
    <View style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 20, padding: 16, gap: 12 }} testID="email-code-check">
      <T style={{ fontFamily: font.bold, fontSize: 16 }}>{title}</T>
      <Hint>{intro}</Hint>
      {!email ? (
        <ErrorText>{`This account has no confirmed email. Email ${APP_INFO.supportEmail} and we'll help.`}</ErrorText>
      ) : !sent ? (
        <>
          <T style={{ fontSize: 14 }}>We'll email a 6-digit code to <T style={{ fontFamily: font.bold, fontSize: 14 }}>{email}</T>.</T>
          <ErrorText>{error}</ErrorText>
          <Button title="Email me a code" busyTitle="Sending…" busy={busy} onPress={() => void send()} testID="email-code-send" />
        </>
      ) : (
        <View style={{ gap: 12 }} accessibilityLabel={title}>
          <Field label={`Enter the code we emailed to ${email}`} value={code} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6}
            placeholder="••••••" textContentType="oneTimeCode" autoFocus editable={!busy}
            onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))} onSubmitEditing={() => void check()} testID="email-code" />
          <ErrorText>{error}</ErrorText>
          <Button title="Confirm" busyTitle="Checking…" busy={busy} disabled={code.length !== 6} onPress={() => void check()} testID="email-code-confirm" />
          <Button variant="link" title={resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"} disabled={busy || resendIn > 0}
            onPress={() => void send()} />
          <T style={{ color: c.muted, fontSize: 12 }}>Not there? Check spam. The code works for 10 minutes.</T>
        </View>
      )}
    </View>
  );
}
