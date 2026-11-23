import { useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { formatPhone } from "@shared/format";
import { GRADE_HINTS, GRADE_LABELS, GRADES, PROVISIONAL_BELOW, type Grade } from "@shared/money/payScore";
import { PLAYER_TYPES, playerTypesLabel, UPI_PATTERN } from "@shared/profile";
import { Button, ErrorText, Field, GradeBadge, Hint } from "@/components/ui";
import {
  Avatar, Chip, DarkCard, Icon, Label, ListCard, Loading, RefreshScreen, Row, SectionTitle, SmallButton, TopBar, dark, type IconName,
} from "@/components/kit";
import { checkConfirmCode, removeAvatar, saveProfile, sendConfirmCode, uploadAvatar } from "@/lib/actions";
import { loadProfile, type ProfileData } from "@/lib/data";
import { emailSupport, openSite } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Average days to pay, in words for the Form card. */
function payTime(days: number | null) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}

/** Profile (src/app/profile/(tab)/page.tsx): your Form, details, login and help. */
export default function Profile() {
  const c = useColors();
  const { signOut } = useAppSession();
  const q = useQuery({ queryKey: keys.profile, queryFn: loadProfile });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  const grade = p.pay_grade as Grade | null;

  return (
    <RefreshScreen testID="profile-screen" onRefresh={() => q.refetch()} header={<TopBar title="Profile" eyebrow="Your Form and details" />}>
      <DarkCard>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Photo p={p} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: dark.text, fontFamily: font.bold, fontSize: 21 }}>{p.full_name}</Text>
            <Text style={{ color: dark.muted, fontSize: 13 }}>{playerTypesLabel(p.player_types) || "Player"}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Label color={dark.muted}>Form</Label>
            <Text style={{ color: dark.text }}>
              {grade ? <Text style={{ fontFamily: font.heavy, fontSize: 52 }}>{grade} </Text> : null}
              <Text style={{ fontFamily: font.medium, fontSize: 18 }}>{grade ? GRADE_LABELS[grade] : "New, no history yet"}</Text>
            </Text>
          </View>
          {p.streak >= 2 && <Chip tone="gold">🔥 {p.streak} on time in a row</Chip>}
        </View>
        <Text style={{ color: dark.muted, fontSize: 13 }}>
          {grade
            ? p.dues_count < PROVISIONAL_BELOW
              ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
              : `${p.on_time_pct ?? 0}% paid on time across ${p.dues_count} matches`
            : "Rated after your first match"}
        </Text>
        {p.dues_count > 0 && (
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: dark.line, paddingTop: 12, marginTop: 4 }}>
            {[["Matches", String(p.dues_count)], ["On time", `${p.on_time_pct ?? 0}%`], ["Usual pay time", payTime(p.avg_days_to_pay)]].map(([k, v]) => (
              <View key={k} style={{ flex: 1 }}>
                <Text style={{ color: dark.muted, fontSize: 10, fontFamily: font.semibold }}>{k.toUpperCase()}</Text>
                <Text style={{ color: dark.text, fontSize: 20, fontFamily: font.regular, marginTop: 4 }}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </DarkCard>

      <SectionTitle>Your details</SectionTitle>
      <Details p={p} />

      <SectionTitle>Login details</SectionTitle>
      <ListCard>
        <Row first title="Mobile number" subtitle={p.phone ? `${formatPhone(p.phone.replace(/\D/g, ""))} · Log in with a WhatsApp code. Others see it masked.` : "Not added yet"}
          right={<SmallButton title="Change" onPress={() => openSite("/profile/number")} />} chevron={false} />
        <Row title="Email" subtitle={p.email ? `${p.email}${p.email_confirmed ? " · Verified" : " · Not confirmed yet"}` : "Not added yet"}
          right={<SmallButton title={p.email ? "Change" : "Add"} onPress={() => openSite("/profile")} />} chevron={false} />
      </ListCard>
      <Hint>Number and email changes are done on the website for now (they need an email link as well as a WhatsApp code).</Hint>

      <SectionTitle>What Form means</SectionTitle>
      <ListCard label="What Form means">
        {GRADES.map((g, i) => (
          <Row key={g} first={i === 0} left={<GradeBadge grade={g} size={32} />}
            title={<Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{GRADE_LABELS[g]}{g === grade ? <Text style={{ color: c.muted, fontSize: 12 }}> (you)</Text> : null}</Text>}
            subtitle={GRADE_HINTS[g]} />
        ))}
      </ListCard>
      <Hint>
        Late means more than 3 days after the match is finalized. A payment counts from the moment you submit it, even while it's In Review. A payment
        marked "not received" counts as late. Recent matches count most, so you can always improve.
      </Hint>

      <SectionTitle>Help & account</SectionTitle>
      <ListCard>
        <LinkRow first icon="help-circle-outline" title="Help & FAQs" onPress={() => openSite("/help")} />
        <LinkRow icon="mail-outline" title="Support" subtitle={APP_INFO.supportEmail} onPress={emailSupport} />
        <LinkRow icon="shield-checkmark-outline" title="Privacy notice" onPress={() => openSite("/privacy")} />
        <LinkRow icon="document-text-outline" title="Terms of Service" onPress={() => openSite("/terms")} />
        <Pressable onPress={() => Alert.alert("Log out", "You'll need a WhatsApp code to log in again.", [
          { text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => void signOut() },
        ])} accessibilityRole="button" testID="log-out"
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: c.line }}>
          <View style={{ width: 40, height: 40, borderRadius: 16, backgroundColor: c.ballSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="log-out-outline" size={19} color={c.owe} />
          </View>
          <Text style={{ color: c.owe, fontFamily: font.semibold, fontSize: 16 }}>Log out</Text>
        </Pressable>
        <LinkRow icon="trash-outline" title={p.deletion_requested_at ? "Account deletion requested" : "Delete account"} muted
          onPress={() => openSite("/profile/delete")} />
      </ListCard>
    </RefreshScreen>
  );
}

function LinkRow({ icon, title, subtitle, onPress, first, muted }: {
  icon: IconName; title: string; subtitle?: string; onPress: () => void; first?: boolean; muted?: boolean;
}) {
  const c = useColors();
  return (
    <Row first={first} onPress={onPress} title={<Text style={{ color: muted ? c.muted : c.ink, fontFamily: font.semibold, fontSize: 16 }}>{title}</Text>}
      subtitle={subtitle}
      left={<View style={{ width: 40, height: 40, borderRadius: 16, backgroundColor: c.wash, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={19} /></View>} />
  );
}

/** Your photo with a camera button: pick, crop square, shrink, upload (into your own folder only). */
function Photo({ p }: { p: ProfileData }) {
  const [busy, setBusy] = useState(false);
  const after = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.profile }),
    queryClient.invalidateQueries({ queryKey: keys.home }),
  ]);
  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    const r = await uploadAvatar(p.id, res.assets[0].uri, p.avatar_url);
    setBusy(false);
    if (r.error) Alert.alert("Photo", r.error);
    else await after();
  }
  function choose() {
    if (!p.avatar_url) return void pick();
    Alert.alert("Your photo", undefined, [
      { text: "Change photo", onPress: () => void pick() },
      { text: "Remove photo", style: "destructive", onPress: async () => {
        setBusy(true);
        const r = await removeAvatar(p.avatar_url);
        setBusy(false);
        if (r.error) Alert.alert("Photo", r.error);
        else await after();
      } },
      { text: "Cancel", style: "cancel" },
    ]);
  }
  return (
    <Pressable onPress={choose} disabled={busy} accessibilityRole="button" accessibilityLabel={p.avatar_url ? "Change photo" : "Add photo"}
      testID="photo" style={{ opacity: busy ? 0.5 : 1 }}>
      <Avatar name={p.full_name} src={p.avatar_url} size={72} />
      <View style={{ position: "absolute", right: -4, bottom: -4, width: 32, height: 32, borderRadius: 16, backgroundColor: "#f2f4f7", alignItems: "center", justifyContent: "center" }}>
        <Icon name="camera-outline" size={16} color="#0b0f14" />
      </View>
    </Pressable>
  );
}

/**
 * Name, player types and UPI ID, saved through our server so a UPI change sends
 * its notices. Changing or removing a saved UPI ID needs a fresh WhatsApp code
 * first (the database checks it too); adding the first one doesn't.
 */
function Details({ p }: { p: ProfileData }) {
  const c = useColors();
  const { refresh: refreshSession } = useAppSession();
  const [name, setName] = useState(p.full_name);
  const [types, setTypes] = useState<string[]>(p.player_types ?? []);
  const [upi, setUpi] = useState(p.upi_full ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Confirmed here, or a code in the last 10 minutes according to the database.
  const [confirmedHere, setConfirmed] = useState(false);
  const confirmed = confirmedHere || !!p.upi.confirmed;

  const savedUpi = p.upi_full ?? "";
  const codeNeeded = p.upi.code_needed ?? !!p.upi_full;
  const changing = codeNeeded && upi.trim().toLowerCase() !== savedUpi.trim().toLowerCase();

  async function save() {
    setError(null);
    setSaved(false);
    if (upi.trim() && !UPI_PATTERN.test(upi.trim())) return setError("That UPI ID doesn't look right. It should look like name@okaxis.");
    setBusy(true);
    const r = await saveProfile({ fullName: name, upiId: upi, playerTypes: types });
    setBusy(false);
    if (r.error) return setError(r.error);
    setSaved(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.profile }),
      queryClient.invalidateQueries({ queryKey: keys.home }),
      refreshSession(),
    ]);
  }

  return (
    <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 16, gap: 14, borderWidth: 1, borderColor: c.line }} testID="details">
      <Field label="Name" value={name} onChangeText={(t) => { setName(t); setSaved(false); }} maxLength={80} testID="profile-name" />
      <View style={{ gap: 8 }}>
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Player type</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {PLAYER_TYPES.map((t) => {
            const on = types.includes(t.value);
            return (
              <Pressable key={t.value} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`type-${t.value}`}
                onPress={() => { setTypes((v) => (on ? v.filter((x) => x !== t.value) : [...v, t.value])); setSaved(false); }}
                style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", borderWidth: 1,
                  borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : c.card }}>
                <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Field label="UPI ID" optional value={upi} onChangeText={(t) => { setUpi(t); setSaved(false); }} placeholder="yourname@okaxis"
          autoCapitalize="none" autoCorrect={false} spellCheck={false} testID="profile-upi" />
        <Hint>
          Stored encrypted. Others see it masked ({p.upi_masked ?? "ab••••@okaxis"}); it's only used inside a payment link when your treasurer pays you back.
        </Hint>
      </View>
      {changing && (
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="text" style={{ color: c.goldInk, backgroundColor: c.goldSoft, padding: 12, borderRadius: 16, overflow: "hidden", fontSize: 14, lineHeight: 20 }}>
            {upi.trim() ? "Changing" : "Removing"} your UPI ID needs a WhatsApp code, so no one else can send your team's money somewhere else. We'll also let you
            know on WhatsApp and by email.
          </Text>
          {confirmed ? (
            <Text style={{ color: c.pitch, backgroundColor: c.turf, padding: 12, borderRadius: 16, overflow: "hidden", fontFamily: font.medium }} testID="confirmed">
              Confirmed it's you. Save within 10 minutes.
            </Text>
          ) : (
            <ConfirmItsYou phone={p.phone} onConfirmed={() => setConfirmed(true)} />
          )}
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      {saved && <Text style={{ color: c.pitch, backgroundColor: c.turf, padding: 12, borderRadius: 16, overflow: "hidden", fontFamily: font.medium }}>Saved.</Text>}
      <Button title="Save changes" busyTitle="Saving…" busy={busy} disabled={changing && !confirmed} onPress={save} testID="profile-save" />
    </View>
  );
}

/** A WhatsApp code to your own number, before something sensitive (src/components/ConfirmItsYou.tsx). */
function ConfirmItsYou({ phone, onConfirmed }: { phone: string | null; onConfirmed: () => void }) {
  const c = useColors();
  const digits = (phone ?? "").replace(/\D/g, "");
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
    const r = await sendConfirmCode(digits);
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
      <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 16 }}>Confirm it's you</Text>
      {!sent ? (
        <>
          <Hint>
            We'll send a code on WhatsApp to your registered number, {formatPhone(digits)}. It comes from {APP_INFO.name} ({APP_INFO.whatsappNumber}), the
            same as when you log in.
          </Hint>
          <ErrorText>{error}</ErrorText>
          <Button variant="ghost" title="Send code on WhatsApp" busyTitle="Sending…" busy={busy} onPress={send} testID="confirm-send" />
        </>
      ) : (
        <>
          <Field label="Enter the code to change your UPI ID" value={code} onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad" maxLength={6} placeholder="••••••" textContentType="oneTimeCode" autoComplete="sms-otp" testID="confirm-code"
            style={{ textAlign: "center", fontSize: 24, letterSpacing: 8 }} />
          <ErrorText>{error}</ErrorText>
          <Button title="Confirm" busyTitle="Checking…" busy={busy} disabled={code.length !== 6} onPress={check} testID="confirm-check" />
          <Button variant="link" title={resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"} disabled={busy || resendIn > 0} onPress={send} />
        </>
      )}
    </View>
  );
}
