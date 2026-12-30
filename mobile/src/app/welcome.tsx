import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { HINTS, LIMITS } from "@shared/text-rules";
import { WELCOME_SAVE_FAILED, welcomeError } from "@shared/welcome";
import { Button, Card, ErrorText, Field, FormScreen, Hint, T } from "@/components/pavilion";
import { PhotoPage } from "@/components/ground";
import { useAppSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "@/components/Press";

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
    <FormScreen testID="welcome-screen" ground>
      <PhotoPage photo="aerial-low" label="One quick step" title="Welcome to CricSplit">
      <View style={{ gap: 20 }}>
        {addedByCaptain && (
          <Card style={{ padding: 18 }}>
            <T style={{ fontFamily: font.semibold }}>Your captain already added you.</T>
            <T style={{ marginTop: 2, color: c.muted, fontSize: 14 }}>Check your name below. Any matches recorded so far are now linked to you.</T>
          </Card>
        )}
        <View style={{ gap: 6 }}>
          <Field label="Your name" value={name} onChangeText={setName} maxLength={LIMITS.playerName} autoComplete="name"
            textContentType="name" testID="name-input" />
          <Hint>{HINTS.playerName}</Hint>
        </View>
        <View style={{ gap: 6 }}>
          <Field label="UPI ID" optional value={upi} onChangeText={setUpi} placeholder="yourname@okaxis" autoCapitalize="none"
            autoCorrect={false} spellCheck={false} testID="upi-input" />
          <Hint>Needed if you're a treasurer or captain, so teammates can pay you. Only your captain and treasurer see it.</Hint>
        </View>
        <Press onPress={() => setConsent((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}
          testID="consent" style={{ flexDirection: "row", gap: 12, borderWidth: 1, borderColor: c.line, borderRadius: 26, backgroundColor: c.card1, padding: 16 }}>
          <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: consent ? c.cta : c.faint,
            backgroundColor: consent ? c.cta : "transparent", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
            {consent ? <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={c.ctaInk} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12.5l4.5 4.5L19 7" /></Svg> : null}
          </View>
          <T style={{ flex: 1, fontSize: 14.5, lineHeight: 21 }}>
            I understand that my <Text style={{ fontFamily: font.bold }}>payment history is visible to captains and treasurers</Text> of teams I play for, and
            my <Text style={{ fontFamily: font.bold }}>Form rating is public</Text> to other CricSplit players. My phone number and UPI ID are never public.{" "}
            <Text style={{ fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => router.push("/legal/privacy")}>
              Read the privacy notice
            </Text>.
          </T>
        </Press>
        <ErrorText>{error}</ErrorText>
        <Button title="Continue" busyTitle="Saving…" busy={busy} onPress={onContinue} testID="continue" />
      </View>
      </PhotoPage>
    </FormScreen>
  );
}
