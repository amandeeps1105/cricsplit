import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { codeRequest, codeScreenNumber, LOGIN_TEXT, RESEND_SECONDS, sendCodeErrorText } from "@shared/login";
import { isJunkMobile, toE164 } from "@shared/phone";
import { useBotCheck } from "@/components/BotCheck";
import { Ground, GroundHead, GroundSheet, PhotoLine, PhotoTitle, useU } from "@/components/ground";
import { Button, ErrorText, Field, FormScreen, Hint, Note, T, type InputRef } from "@/components/pavilion";
import { CONFIG } from "@/lib/config";
import { useFocusAfterSplash } from "@/lib/splash";
import { useShared } from "@/lib/shared-picture";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Only in GitHub's test copy (.github/workflows/share-check.yml): shows what was read from the made-up receipt it shares. */
const READ_CHECK = process.env.EXPO_PUBLIC_SHARE_CHECK === "1";

/** Whether new sign-ups are open (asks nothing about any number). */
async function signupsOpen() {
  const { data, error } = await supabase.rpc("signups_open");
  return error ? true : data !== false;
}

/**
 * Login with a WhatsApp code: the same steps and words as the website's
 * LoginForm. Supabase sends the code through our existing WhatsApp hook.
 * Once the code is right, the layout moves on by itself (Welcome, On hold or Home).
 */
export default function Login() {
  const c = useColors();
  const u = useU();
  const shared = useShared();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const attempt = useRef(0);
  const woken = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<InputRef>(null);
  const phoneRef = useRef<InputRef>(null);
  const botCheck = useBotCheck();
  // The number box opens the keyboard only after the opening animation (fresh installs).
  useFocusAfterSplash(phoneRef, step === "phone");

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /** Wakes the code sender while he types his number, so the code goes out faster (website `getReady`). */
  function getReady() {
    if (woken.current) return;
    woken.current = true;
    void fetch(`${CONFIG.site}/api/auth/send-sms`, { cache: "no-store" }).catch(() => {});
  }

  /** Sends the code; the reason if it couldn't go out. A newer try (Change number) makes an older one's answer moot. */
  async function sendCode(target: string): Promise<string | null> {
    const mine = ++attempt.current;
    setSending(true);
    setSent(false);
    setError(null);
    let text: string | null = null;
    try {
      const captchaToken = await botCheck.getToken();
      const { error: e } = await supabase.auth.signInWithOtp(codeRequest(target, captchaToken));
      if (e) text = await sendCodeErrorText(e, signupsOpen);
    } catch {
      text = LOGIN_TEXT.couldNotSend;
    }
    if (mine !== attempt.current) return null;
    setSending(false);
    if (text === null) {
      setSent(true);
      setResendIn(RESEND_SECONDS);
    }
    return text;
  }

  async function onSendCode() {
    if (busy || sending) return;
    const e164 = toE164(phoneInput);
    if (!e164) {
      setError(LOGIN_TEXT.badNumber);
      return;
    }
    // Made-up numbers (9999999999, 1234567890...) are refused before a code is sent, like the website.
    if (isJunkMobile(e164)) {
      setError(LOGIN_TEXT.junkNumber);
      return;
    }
    // The code screen comes at once, while WhatsApp is still taking the message (owner, 28 Dec 2026, section 33).
    // If it couldn't go out, he's back at his number with the reason.
    setPhone(e164);
    setCode("");
    setStep("code");
    setTimeout(() => codeRef.current?.focus(), 50);
    const problem = await sendCode(e164);
    if (problem) {
      setStep("phone");
      setError(problem);
    }
  }

  async function onLogIn() {
    // The keyboard's own button comes here too, so the same rules as the Log In button (owner, 30 Dec 2026: it got round them).
    if (busy) return;
    if (sending) return setError(LOGIN_TEXT.notSentYet);
    if (!/^[0-9]{6}$/.test(code)) {
      setError(LOGIN_TEXT.badCode);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
    if (e) {
      setBusy(false);
      setError(LOGIN_TEXT.wrongCode);
    }
    // Success: the session changes and the layout opens the next screen.
  }

  return (
    <FormScreen testID="login-screen" ground>
      <Ground photo="aerial" height={153.85} room={83} top={<>
        <GroundHead back backTo="/welcome" space={[0, 0]}>
          <View style={{ paddingTop: 14 }}>
            <PhotoTitle>Log In</PhotoTitle>
            <PhotoLine style={{ marginTop: 6 }}>No password needed.</PhotoLine>
          </View>
        </GroundHead>
        <View style={{ height: Math.max(0, u * 92 - 190) }} />
      </>}>
        <GroundSheet>
          <View style={{ gap: 16 }}>
            {shared.status === "picture" || shared.status === "opening" ? <Note testID="shared-waiting">{`Log in first. Your screenshot is waiting.${READ_CHECK ? ` ${JSON.stringify(shared)}` : ""}`}</Note> : null}
            {step === "phone" ? (
              <>
                <View>
                  <Field inputRef={phoneRef} label="Mobile number" prefix="+91" value={phoneInput}
                    onChangeText={(t) => { getReady(); setPhoneInput(t); }} onFocus={getReady}
                    keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" placeholder="98765 43210"
                    editable={!busy} returnKeyType="send" onSubmitEditing={onSendCode} testID="phone-input" />
                  <Hint style={{ marginTop: 8 }}>We'll send a 6-digit code to this number on WhatsApp. No password.</Hint>
                </View>
                <ErrorText>{error}</ErrorText>
                <Button title="Send code on WhatsApp" disabled={busy || phoneInput.trim() === ""} onPress={onSendCode} testID="send-code" />
                <T style={{ color: c.muted, fontSize: 15, textAlign: "center", lineHeight: 21 }}>
                  Already added by your captain? Use the same number and your matches will be waiting.
                </T>
              </>
            ) : (
              <>
                <View>
                  <Field inputRef={codeRef} label={`Enter the code sent to ${codeScreenNumber(phone)}`} value={code}
                    onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))}
                    keyboardType="number-pad" maxLength={6} placeholder="••••••" editable={!busy}
                    // The phone offers the code from the message (iOS: from Messages; Android: SMS retriever / autofill).
                    textContentType="oneTimeCode" autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
                    returnKeyType="done" onSubmitEditing={onLogIn} testID="code-input"
                    style={{ textAlign: "center", fontSize: 26, letterSpacing: 12, fontFamily: font.medium }} />
                  <Hint style={{ marginTop: 8 }}>
                    It's on WhatsApp from {APP_INFO.name} ({APP_INFO.whatsappNumber}). Save the number so you always recognise it.
                  </Hint>
                  <T testID="code-status" accessibilityLiveRegion="polite" style={{ marginTop: 6, color: c.muted, fontSize: 14, lineHeight: 20, minHeight: 40 }}>
                    {sending ? "Sending your code to WhatsApp…"
                      : <>{sent ? <Text style={{ color: c.pitch, fontFamily: font.semibold }}>Code sent. </Text> : null}Check WhatsApp for a message from CricSplit. The code expires in 5 minutes.</>}
                  </T>
                </View>
                <ErrorText>{error}</ErrorText>
                <Button title="Log in" busyTitle="Checking…" busy={busy} disabled={sending || code.length !== 6} onPress={onLogIn} testID="log-in" />
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Button variant="link" title="Change number" onPress={() => { attempt.current++; setSending(false); setStep("phone"); setError(null); botCheck.prepare(); }} testID="change-number" />
                  <Button variant="link" title={resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"} disabled={busy || sending || resendIn > 0}
                    onPress={async () => { const problem = await sendCode(phone); if (problem) setError(problem); }} testID="resend-code" />
                </View>
              </>
            )}
            {botCheck.element}
            <T style={{ color: c.muted, fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 4 }}>
              By continuing you agree to our{" "}
              <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => router.push("/legal/terms")}>Terms of Service</Text>
              {" "}and{" "}
              <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => router.push("/legal/privacy")}>Privacy Notice</Text>.
            </T>
          </View>
        </GroundSheet>
      </Ground>
    </FormScreen>
  );
}
