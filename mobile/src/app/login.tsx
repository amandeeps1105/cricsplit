import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { codeRequest, codeScreenNumber, LOGIN_TEXT, RESEND_SECONDS, sendCodeErrorText } from "@shared/login";
import { isJunkMobile, toE164 } from "@shared/phone";
import { useBotCheck } from "@/components/BotCheck";
import { Button, Card, ErrorText, Field, FormScreen, HeroHeader, Hint, LIFT, T, type InputRef } from "@/components/pavilion";
import { useFocusAfterSplash } from "@/lib/splash";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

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
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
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

  async function sendCode(target: string) {
    setBusy(true);
    setError(null);
    const captchaToken = await botCheck.getToken();
    const { error: e } = await supabase.auth.signInWithOtp(codeRequest(target, captchaToken));
    if (e) {
      const text = await sendCodeErrorText(e, signupsOpen);
      setBusy(false);
      setError(text);
      return false;
    }
    setBusy(false);
    setResendIn(RESEND_SECONDS);
    return true;
  }

  async function onSendCode() {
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
    setPhone(e164);
    if (await sendCode(e164)) {
      setCode("");
      setStep("code");
      setTimeout(() => codeRef.current?.focus(), 50);
    }
  }

  async function onLogIn() {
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
    <FormScreen testID="login-screen">
      <HeroHeader eyebrow="No password needed" title="Log in" />
      <View style={{ paddingHorizontal: 16, gap: 20 }}>
      {/* Lifts over the sky with a soft shadow (website login; owner, 17 Dec). */}
      <Card style={[{ padding: 20, gap: 16, marginTop: -80 }, LIFT]}>
        {step === "phone" ? (
          <>
            <Field inputRef={phoneRef} label="Mobile number" prefix="+91" value={phoneInput} onChangeText={setPhoneInput}
              keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" placeholder="98765 43210"
              editable={!busy} returnKeyType="send" onSubmitEditing={onSendCode} testID="phone-input" />
            <Hint>We'll send a 6-digit code to this number on WhatsApp.</Hint>
            <ErrorText>{error}</ErrorText>
            <Button title="Send code on WhatsApp" busyTitle="Sending…" busy={busy} disabled={phoneInput.trim() === ""}
              onPress={onSendCode} testID="send-code" />
          </>
        ) : (
          <>
            <Field inputRef={codeRef} label={`Enter the code sent to ${codeScreenNumber(phone)}`} value={code}
              onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} placeholder="••••••" editable={!busy}
              // The phone offers the code from the message (iOS: from Messages; Android: SMS retriever / autofill).
              textContentType="oneTimeCode" autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
              returnKeyType="done" onSubmitEditing={onLogIn} testID="code-input"
              style={{ textAlign: "center", fontSize: 26, letterSpacing: 12, fontFamily: font.medium }} />
            <Hint>
              It's on WhatsApp from {APP_INFO.name} ({APP_INFO.whatsappNumber}). Save the number so you always recognise it.
              The code expires in 5 minutes.
            </Hint>
            <ErrorText>{error}</ErrorText>
            <Button title="Log in" busyTitle="Checking…" busy={busy} disabled={code.length !== 6} onPress={onLogIn} testID="log-in" />
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Button variant="link" title="Change number" onPress={() => { setStep("phone"); setError(null); botCheck.prepare(); }} testID="change-number" />
              <Button variant="link" title={resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"} disabled={busy || resendIn > 0}
                onPress={() => sendCode(phone)} testID="resend-code" />
            </View>
          </>
        )}
        {botCheck.element}
      </Card>
      <Hint>Your captain may have already added you. Use the same number they have, and your matches will be waiting.</Hint>
      <T style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>
        By continuing you agree to our{" "}
        <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline", textTransform: "capitalize" }} accessibilityRole="link" onPress={() => router.push("/legal/terms")}>Terms of Service</Text>
        {" "}and{" "}
        <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline", textTransform: "capitalize" }} accessibilityRole="link" onPress={() => router.push("/legal/privacy")}>privacy notice</Text>.
      </T>
      </View>
    </FormScreen>
  );
}
