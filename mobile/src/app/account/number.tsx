import { useQuery } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { formatPhone } from "@shared/format";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, Button, Card, ErrorText, Field, HeroHeader, Hint, Loading, Note, PavilionScreen, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { loadNumberChange, type NumberChangeState } from "@/lib/data";
import { emailSupport } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const RESEND_SECONDS = 30;
const KEY = ["numberChange"] as const;

/**
 * Change your login number (src/app/profile/number): a link to your trusted email, then a
 * WhatsApp code to the new number. The old number isn't needed, so a lost SIM is fine.
 */
export default function ChangeNumber() {
  const c = useColors();
  const q = useQuery({ queryKey: KEY, queryFn: loadNumberChange });
  const [now] = useState(() => Date.now());
  const waiting = !!q.data?.state.request && !q.data.state.request.confirmed;
  // While waiting for the email link, look again every few seconds.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void q.refetch(), 5000);
    return () => clearInterval(t);
  }, [waiting, q]);
  if (q.data === null) return <Redirect href="/profile" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const { phone, state: s } = q.data;
  const email = s.email;

  let blocker: string | null = null;
  if (s.deletion_pending) blocker = "Your account is waiting to be deleted. Cancel that first (Profile, the three dots, Delete Account), then change your number.";
  else if (s.next_allowed) blocker = `Your number was changed recently. You can change it again from ${when.format(new Date(s.next_allowed))}.`;
  else if (email.state === "none") blocker = "To change your number, first add & verify your email in Profile. We'll send a link there to confirm it's you.";
  else if (email.state === "unverified") blocker = "Confirm your email first: tap the link we sent you. You can send it again or cancel it in Profile.";
  else if (email.trusted_from && new Date(email.trusted_from).getTime() > now) {
    blocker = `Your email ${email.email} can be used for this from ${when.format(new Date(email.trusted_from))}. New emails wait 7 days, so nobody who borrows your phone can add theirs and move your account.`;
  }

  return (
    <PavilionScreen tabBar="profile" testID="number-screen" onRefresh={() => q.refetch()}>
      <HeroHeader back eyebrow="Your account" title="Change your number" bell={<HeaderBell />} />
      <Body>
        <Card style={{ marginTop: -80, padding: 20, gap: 16 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>Now: <T style={{ fontFamily: font.bold, fontSize: 14 }}>{phone ? formatPhone(phone) : "–"}</T></T>
          {blocker ? <Note>{blocker}</Note> : <Steps s={s} refetch={() => q.refetch()} />}
        </Card>
        <Pressable onPress={emailSupport} style={{ marginTop: 20 }}>
          <Hint>
            For your safety, a number change is confirmed by your email as well as the new number. Afterwards we let your old and new number and your
            email know, you're logged out everywhere else, and your old number can't be used on CricSplit for 7 days. Lost access to your email? Email{" "}
            <Text style={{ fontFamily: font.semibold, textDecorationLine: "underline" }}>{APP_INFO.supportEmail}</Text>.
          </Hint>
        </Pressable>
      </Body>
    </PavilionScreen>
  );
}

/** The steps: new number → link to your email → WhatsApp code to the new number (NumberChange.tsx). */
function Steps({ s, refetch }: { s: NumberChangeState; refetch: () => Promise<unknown> }) {
  const c = useColors();
  const { refresh } = useAppSession();
  const req = s.request;
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function step(fn: () => Promise<A.Result>, ok?: () => void) {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.error) return setError(r.error);
    ok?.();
  }
  const cancel = () => step(A.cancelNumberChange, () => { setSent(false); void refetch(); });

  // 1. Which number?
  if (!req) {
    return (
      <View style={{ gap: 12 }}>
        <Field label="New mobile number" prefix="+91" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="98765 43210" testID="new-phone" />
        <Hint>We'll email a link to <T style={{ fontFamily: font.bold, fontSize: 13 }}>{s.email.email}</T>. After you confirm it, a WhatsApp code goes to the new number.</Hint>
        <ErrorText>{error}</ErrorText>
        <Button title="Email me the link" busyTitle="Sending…" busy={busy} onPress={() => void step(() => A.requestNumberChange(phone), () => void refetch())} testID="number-request" />
      </View>
    );
  }
  // 2. Waiting for the email link.
  if (!req.confirmed) {
    return (
      <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
        <T style={{ fontFamily: font.semibold }}>Check your email</T>
        <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
          We sent a link to <T style={{ fontFamily: font.bold, fontSize: 14 }}>{s.email.email}</T> to change your number to{" "}
          <T style={{ fontFamily: font.bold, fontSize: 14 }}>{formatPhone(req.target)}</T>. Open it and press Confirm (check spam too). This screen moves on by itself.
        </T>
        <Button variant="ghost" title="I've confirmed it" onPress={() => void refetch()} />
        <Pressable onPress={() => void cancel()} disabled={busy} style={{ alignItems: "center", minHeight: 40, justifyContent: "center" }}>
          <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Cancel the change</Text>
        </Pressable>
      </View>
    );
  }
  // 3. Link confirmed: WhatsApp code to the new number.
  return (
    <View style={{ gap: 12 }}>
      <Note tone="green" role="status">Email confirmed.</Note>
      {!sent ? (
        <>
          <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
            Now we'll send a code on WhatsApp to your new number, <T style={{ fontFamily: font.bold, fontSize: 14 }}>{formatPhone(req.target)}</T>. It comes from{" "}
            {APP_INFO.name} ({APP_INFO.whatsappNumber}). Ask for it within 15 minutes of confirming the link.
          </T>
          <ErrorText>{error}</ErrorText>
          <Button title="Send code on WhatsApp" busyTitle="Sending…" busy={busy} testID="number-send-code"
            onPress={() => void step(() => A.sendNewNumberCode(req.target), () => { setSent(true); setCode(""); setResendIn(RESEND_SECONDS); })} />
        </>
      ) : (
        <>
          <Field label={`Enter the code sent to ${formatPhone(req.target)}`} value={code} onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad" maxLength={6} placeholder="••••••" textContentType="oneTimeCode" autoComplete="sms-otp" testID="number-code"
            style={{ textAlign: "center", fontSize: 24, letterSpacing: 8 }} />
          <ErrorText>{error}</ErrorText>
          <Button title="Change my number" busyTitle="Changing…" busy={busy} disabled={code.length !== 6} testID="number-confirm"
            onPress={() => void step(() => A.confirmNewNumber(req.target, code), async () => {
              await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: keys.profile })]);
              router.back();
            })} />
          <Button variant="link" title={resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"} disabled={busy || resendIn > 0}
            onPress={() => void step(() => A.sendNewNumberCode(req.target), () => setResendIn(RESEND_SECONDS))} />
        </>
      )}
      <Pressable onPress={() => void cancel()} disabled={busy} style={{ alignItems: "center", minHeight: 40, justifyContent: "center" }}>
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Cancel the change</Text>
      </Pressable>
    </View>
  );
}
