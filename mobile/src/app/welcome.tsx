import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { WELCOME_SAVE_FAILED, welcomeError } from "@shared/welcome";
import { Body, Button, Card, ErrorText, Eyebrow, Field, Hint, Notice, Screen, Strong, Title } from "@/components/ui";
import { openSite } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/**
 * One quick step after the first login: name, UPI ID (optional) and the consent
 * line. Same checks and words as the website's Welcome; the database checks again
 * (update_my_profile, accept_history_visibility).
 */
export default function Welcome() {
  const { me, refresh } = useAppSession();
  const c = useColors();
  const [name, setName] = useState(me?.fullName === "Player" ? "" : (me?.fullName ?? ""));
  const [upi, setUpi] = useState(me?.upi ?? "");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedByCaptain, setAddedByCaptain] = useState(false);

  // Added by a captain before signing up: the profile already has teams.
  useEffect(() => {
    supabase.rpc("player_dues").then(({ data }) => setAddedByCaptain(Array.isArray(data) && data.length > 0));
  }, []);

  async function onContinue() {
    const invalid = welcomeError({ name, upi, consent });
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: e1 } = await supabase.rpc("update_my_profile", { p_full_name: name.trim(), p_upi_id: upi.trim() });
    const { error: e2 } = e1 ? { error: e1 } : await supabase.rpc("accept_history_visibility");
    if (e1 || e2) {
      setBusy(false);
      setError(WELCOME_SAVE_FAILED);
      return;
    }
    await refresh(); // the layout then opens Home
  }

  return (
    <Screen testID="welcome-screen">
      <View style={{ gap: 6, marginTop: 24 }}>
        <Eyebrow>One quick step</Eyebrow>
        <Title>Welcome to CricSplit</Title>
      </View>
      <Card>
        {addedByCaptain && (
          <Notice>Your captain already added you. Check your name below. Any matches recorded so far are now linked to you.</Notice>
        )}
        <Field label="Your name" value={name} onChangeText={setName} maxLength={80} autoComplete="name"
          textContentType="name" testID="name-input" />
        <View style={{ gap: 6 }}>
          <Field label="UPI ID" optional value={upi} onChangeText={setUpi} placeholder="yourname@okaxis" autoCapitalize="none"
            autoCorrect={false} spellCheck={false} testID="upi-input" />
          <Hint>Needed if you're a treasurer or captain, so teammates can pay you. Only your captain and treasurer see it.</Hint>
        </View>
        <Pressable onPress={() => setConsent((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}
          testID="consent" style={{ flexDirection: "row", gap: 12, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 14 }}>
          <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: consent ? c.cta : c.faint,
            backgroundColor: consent ? c.cta : "transparent", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
            {consent ? <Text style={{ color: c.ctaInk, fontFamily: font.heavy, fontSize: 14 }}>✓</Text> : null}
          </View>
          <Body style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
            I understand that my <Strong>payment history is visible to captains and treasurers</Strong> of teams I play for, and
            my <Strong>Form rating is public</Strong> to other CricSplit players. My phone number and UPI ID are never public.{" "}
            <Text style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => openSite("/privacy")}>
              Read the privacy notice
            </Text>.
          </Body>
        </Pressable>
        <ErrorText>{error}</ErrorText>
        <Button title="Continue" busyTitle="Saving…" busy={busy} onPress={onContinue} testID="continue" />
      </Card>
    </Screen>
  );
}
