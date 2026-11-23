import { useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { formatPhone } from "@shared/format";
import { GRADE_HINTS, GRADE_LABELS, GRADES, PROVISIONAL_BELOW, type Grade } from "@shared/money/payScore";
import { PLAYER_TYPES, playerTypesLabel, UPI_PATTERN } from "@shared/profile";
import { HeaderBell } from "@/components/HeaderBell";
import {
  CameraIcon, DocIcon, FlameIcon, HelpIcon, LogoutIcon, MailIcon, MoonIcon, PhoneIcon, ShieldIcon, SunIcon, TrashIcon,
} from "@/components/icons";
import {
  Avatar, Body, Button, Card, Chip, ErrorText, Field, GradeBadge, HeroHeader, Hint, IconWell, LabelMono, ListCard, Loading, Note, ObsCard, ObsChip,
  PavilionScreen, Row, SectionTitle, SmallButton, T,
} from "@/components/pavilion";
import { checkConfirmCode, removeAvatar, saveProfile, sendConfirmCode, uploadAvatar } from "@/lib/actions";
import { loadProfile, type ProfileData } from "@/lib/data";
import { emailSupport, openSite } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { obs, useColors, useTheme, type ThemeMode } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Average days to pay, in words for the Form card. */
function payTime(days: number | null) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}

/** Profile (src/app/profile/(tab)/page.tsx): your Form, details, login, appearance and help. */
export default function Profile() {
  const c = useColors();
  const { signOut } = useAppSession();
  const q = useQuery({ queryKey: keys.profile, queryFn: loadProfile });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  const grade = p.pay_grade as Grade | null;

  return (
    <PavilionScreen testID="profile-screen" onRefresh={() => q.refetch()}>
      <HeroHeader eyebrow="Your Form and details" title="Profile" bell={<HeaderBell />} />
      <Body>
        <ObsCard testID="form-card">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Photo p={p} />
            <View style={{ flex: 1 }}>
              <T numberOfLines={1} style={{ color: obs.ink, fontFamily: font.semibold, fontSize: 22, letterSpacing: -0.4 }}>{p.full_name}</T>
              <T style={{ color: obs.muted, fontSize: 14 }}>{playerTypesLabel(p.player_types) || "Player"}</T>
            </View>
          </View>
          <LabelMono color={obs.muted} style={{ marginTop: 22 }}>Form</LabelMono>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, flexShrink: 1 }}>
              {grade ? <Text style={{ color: obs.ink, fontFamily: font.light, fontSize: 60, lineHeight: 64, letterSpacing: -2 }}>{grade}</Text> : null}
              <T style={{ color: obs.ink, fontFamily: font.medium, fontSize: 19 }}>{grade ? GRADE_LABELS[grade] : "New, no history yet"}</T>
            </View>
            {p.streak >= 2 && <ObsChip><FlameIcon size={14} color="#ffc978" /><T style={{ color: "#fff", fontFamily: font.semibold, fontSize: 12.5 }}>{p.streak} on time in a row</T></ObsChip>}
          </View>
          <T style={{ color: obs.muted, fontSize: 14, marginTop: 4 }}>
            {grade
              ? p.dues_count < PROVISIONAL_BELOW
                ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
                : `${p.on_time_pct ?? 0}% paid on time across ${p.dues_count} matches`
              : "Rated after your first match"}
          </T>
          {p.dues_count > 0 && (
            <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)", paddingTop: 16, marginTop: 18 }}>
              {[["Matches", String(p.dues_count)], ["On time", `${p.on_time_pct ?? 0}%`], ["Usual pay time", payTime(p.avg_days_to_pay)]].map(([k, v], i) => (
                <View key={k} style={{ flex: 1, alignItems: i === 0 ? "flex-start" : i === 1 ? "center" : "flex-end" }}>
                  <LabelMono color={obs.muted} style={{ fontSize: 10 }}>{k}</LabelMono>
                  <Text style={{ color: obs.ink, fontSize: 22, fontFamily: font.light, letterSpacing: -0.5, marginTop: 6 }}>{v}</Text>
                </View>
              ))}
            </View>
          )}
        </ObsCard>

        <Card style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, flexDirection: "row", justifyContent: "space-between" }}>
          {GRADES.map((g) => (
            <View key={g} style={{ opacity: g === grade ? 1 : 0.45, transform: [{ scale: g === grade ? 1.1 : 1 }] }}>
              <GradeBadge grade={g} size={32} />
            </View>
          ))}
        </Card>

        <SectionTitle>Your details</SectionTitle>
        <Details p={p} />

        <SectionTitle>Login details</SectionTitle>
        <ListCard>
          <Row first chevron={false} title={<LabelMini>Mobile number</LabelMini>}
            subtitle={
              <View style={{ gap: 6 }}>
                <T style={{ fontFamily: font.semibold, fontSize: 17 }}>{p.phone ? formatPhone(p.phone.replace(/\D/g, "")) : "Not added yet"}</T>
                {p.phone ? <Chip tone="green">Verified</Chip> : null}
                <T style={{ color: c.muted, fontSize: 12.5 }}>Log in with a WhatsApp code. Others see it masked.</T>
              </View>
            }
            right={<SmallButton title="Change" onPress={() => openSite("/profile/number")} />} />
          <Row chevron={false} title={<LabelMini>Email</LabelMini>}
            subtitle={
              <View style={{ gap: 6 }}>
                <T style={{ fontFamily: font.semibold, fontSize: 17 }}>{p.email ?? "Not added yet"}</T>
                {p.email ? <Chip tone={p.email_confirmed ? "green" : "gold"}>{p.email_confirmed ? "Verified" : "Not confirmed yet"}</Chip> : null}
                {!p.email && <T style={{ color: c.muted, fontSize: 12.5 }}>You'll need it to change your number one day.</T>}
              </View>
            }
            right={<SmallButton primary={!p.email} title={p.email ? "Change" : "Add & verify"} onPress={() => openSite("/profile")} />} />
        </ListCard>

        <SectionTitle>Appearance</SectionTitle>
        <Appearance />

        <SectionTitle>What Form means</SectionTitle>
        <ListCard label="What Form means">
          {GRADES.map((g, i) => (
            <Row key={g} first={i === 0} tint={g === grade ? c.wash : undefined} left={<GradeBadge grade={g} size={30} />}
              title={<T style={{ fontFamily: font.semibold, fontSize: 16 }}>{GRADE_LABELS[g]}{g === grade ? <T style={{ color: c.muted, fontSize: 12 }}>  (you)</T> : null}</T>}
              right={<T numberOfLines={2} style={{ color: c.muted, fontSize: 13, textAlign: "right", maxWidth: 170 }}>{GRADE_HINTS[g]}</T>} />
          ))}
        </ListCard>
        <Hint style={{ marginTop: 10 }}>
          Late means more than 3 days after the match is finalized. A payment counts from the moment you submit it, even while it's In Review. A payment
          marked "not received" counts as late. Recent matches count most, so you can always improve.
        </Hint>

        <SectionTitle>Help & account</SectionTitle>
        <ListCard>
          <LinkRow first icon={<HelpIcon size={19} />} title="Help & FAQs" onPress={() => openSite("/help")} />
          <LinkRow icon={<MailIcon size={19} />} title="Support" subtitle={APP_INFO.supportEmail} onPress={emailSupport} />
          <LinkRow icon={<ShieldIcon size={19} />} title="Privacy notice" onPress={() => openSite("/privacy")} />
          <LinkRow icon={<DocIcon size={19} />} title="Terms of Service" onPress={() => openSite("/terms")} />
          <Row title={<T style={{ color: c.owe, fontFamily: font.semibold, fontSize: 16 }}>Log out</T>} testID="log-out" chevron={false}
            left={<IconWell bg={c.ballSoft}><LogoutIcon size={19} color={c.owe} /></IconWell>}
            onPress={() => Alert.alert("Log out", "You'll need a WhatsApp code to log in again.", [
              { text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => void signOut() },
            ])} />
          <Row onPress={() => openSite("/profile/delete")} left={<View style={{ width: 44, alignItems: "center" }}><TrashIcon size={18} color={c.muted} /></View>}
            title={<T style={{ color: c.muted, fontFamily: font.medium, fontSize: 15 }}>{p.deletion_requested_at ? "Account deletion requested" : "Delete account"}</T>} />
        </ListCard>
      </Body>
    </PavilionScreen>
  );
}

function LabelMini({ children }: { children: string }) {
  const c = useColors();
  return <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12.5, textTransform: "capitalize" }}>{children}</Text>;
}

function LinkRow({ icon, title, subtitle, onPress, first }: { icon: React.ReactNode; title: string; subtitle?: string; onPress: () => void; first?: boolean }) {
  return <Row first={first} onPress={onPress} title={title} subtitle={subtitle} left={<IconWell>{icon}</IconWell>} />;
}

/** Auto / Light / Dark (the website's Appearance card), saved on this phone. */
function Appearance() {
  const c = useColors();
  const { mode, setMode } = useTheme();
  const items: { id: ThemeMode; label: string; icon: (color: string) => React.ReactNode }[] = [
    { id: "auto", label: "Auto", icon: (k) => <PhoneIcon size={17} color={k} /> },
    { id: "light", label: "Light", icon: (k) => <SunIcon size={17} color={k} /> },
    { id: "dark", label: "Dark", icon: (k) => <MoonIcon size={17} color={k} /> },
  ];
  return (
    <Card style={{ padding: 14, gap: 10 }} testID="appearance">
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", backgroundColor: c.wash, borderRadius: 18, padding: 4, gap: 4 }}>
        {items.map((it) => {
          const on = mode === it.id;
          return (
            <Pressable key={it.id} onPress={() => setMode(it.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} testID={`theme-${it.id}`}
              style={[{ flex: 1, minHeight: 46, borderRadius: 14, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" },
                on && { backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2 }]}>
              {it.icon(on ? c.ink : c.muted)}
              <Text style={{ color: on ? c.ink : c.muted, fontFamily: on ? font.semibold : font.medium, fontSize: 15 }}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <T style={{ color: c.muted, fontSize: 12.5 }}>{mode === "auto" ? "Follows your phone. Saved on this device." : "Saved on this device."}</T>
    </Card>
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
      <Avatar name={p.full_name} src={p.avatar_url} size={76} />
      <View style={{ position: "absolute", right: -4, bottom: -4, width: 30, height: 30, borderRadius: 15, backgroundColor: "#0b0f14", borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}>
        <CameraIcon size={15} color="#fff" />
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
    <Card style={{ padding: 18, gap: 16 }} testID="details">
      <Field label="Name" value={name} onChangeText={(t) => { setName(t); setSaved(false); }} maxLength={80} testID="profile-name" />
      <View style={{ gap: 8 }}>
        <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>Player type</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
          {PLAYER_TYPES.map((t) => {
            const on = types.includes(t.value);
            return (
              <Pressable key={t.value} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`type-${t.value}`}
                onPress={() => { setTypes((v) => (on ? v.filter((x) => x !== t.value) : [...v, t.value])); setSaved(false); }}
                style={{ width: "48.5%", minHeight: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1.5,
                  borderColor: on ? c.ink : c.line, backgroundColor: on ? c.wash : c.card }}>
                <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14.5, textTransform: "capitalize" }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Hint>Pick all that apply.</Hint>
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
          <Note>{`${upi.trim() ? "Changing" : "Removing"} your UPI ID needs a WhatsApp code, so no one else can send your team's money somewhere else. We'll also let you know on WhatsApp and by email.`}</Note>
          {confirmed ? (
            <Note tone="green" testID="confirmed">Confirmed it's you. Save within 10 minutes.</Note>
          ) : (
            <ConfirmItsYou phone={p.phone} onConfirmed={() => setConfirmed(true)} />
          )}
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      {saved && <Note tone="green" role="status">Saved.</Note>}
      <Button title="Save changes" busyTitle="Saving…" busy={busy} disabled={changing && !confirmed} onPress={save} testID="profile-save" />
    </Card>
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
      <T style={{ fontFamily: font.semibold, fontSize: 16 }}>Confirm it's you</T>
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
