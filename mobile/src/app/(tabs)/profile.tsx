import { useQuery } from "@tanstack/react-query";
import { emailSupport } from "@/lib/links";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { HINTS, LIMITS } from "@shared/text-rules";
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
import * as A from "@/lib/actions";
import { removeAvatar, saveProfile, uploadAvatar } from "@/lib/actions";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { loadEmailVerify, loadProfile, type ProfileData } from "@/lib/data";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { obs, useColors, useTheme, type ThemeMode } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";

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
  useScreenTiming("/app/profile", !!q.data);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Profile" eyebrow="Your Form and details" />;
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
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 22, minHeight: 28 }}>
            <LabelMono color={obs.muted}>Form</LabelMono>
            {p.streak >= 2 && <ObsChip><FlameIcon size={14} color="#ffc978" /><T maxFontSizeMultiplier={1.2} style={{ color: "#fff", fontFamily: font.semibold, fontSize: 12.5 }}>{p.streak} on time in a row</T></ObsChip>}
          </View>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 4 }}>
            {grade ? <Text maxFontSizeMultiplier={1.2} style={{ color: obs.ink, fontFamily: font.light, fontSize: 60, lineHeight: 64, letterSpacing: -2 }}>{grade}</Text> : null}
            <T numberOfLines={1} style={{ flexShrink: 1, color: obs.ink, fontFamily: font.medium, fontSize: 19 }}>{grade ? GRADE_LABELS[grade] : "New, no history yet"}</T>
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
              {/* Three equal columns, each label and value on one line (big phone text sizes shrink to fit). */}
              {[["Matches", String(p.dues_count)], ["On time", `${p.on_time_pct ?? 0}%`], ["Pay time", payTime(p.avg_days_to_pay)]].map(([k, v], i) => (
                <View key={k} style={{ flex: 1, minWidth: 0, paddingLeft: i ? 8 : 0 }}>
                  <LabelMono color={obs.muted} style={{ fontSize: 10 }}>{k}</LabelMono>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}
                    style={{ color: obs.ink, fontSize: 22, fontFamily: font.light, letterSpacing: -0.5, marginTop: 6 }}>{v}</Text>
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
            right={<SmallButton title="Change" onPress={() => router.push("/account/number")} testID="change-number" />} />
          <EmailRow p={p} />
        </ListCard>

        <SectionTitle>Appearance</SectionTitle>
        <Appearance />

        <SectionTitle tip={<InfoTip id="form" label="Form" />}>What Form means</SectionTitle>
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

        {p.is_admin && (
          <ListCard style={{ marginTop: 24 }}>
            <Row first title={<T style={{ fontFamily: font.semibold }}>Admin</T>} testID="admin-link" onPress={() => router.push("/admin")}
              right={<T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold }}>All teams and players</T>} />
          </ListCard>
        )}

        <SectionTitle>Help & account</SectionTitle>
        <ListCard>
          <LinkRow first icon={<HelpIcon size={19} />} title="Help & FAQs" onPress={() => router.push("/help")} />
          <LinkRow icon={<MailIcon size={19} />} title="Support" subtitle={APP_INFO.supportEmail} onPress={emailSupport} />
          <LinkRow icon={<ShieldIcon size={19} />} title="Privacy notice" onPress={() => router.push("/legal/privacy")} />
          <LinkRow icon={<DocIcon size={19} />} title="Terms of Service" onPress={() => router.push("/legal/terms")} />
          <LinkRow icon={<ShieldIcon size={19} />} title="Your logins" subtitle="Where you're logged in, and logging out the others" onPress={() => router.push("/account/logins")} />
          <LinkRow icon={<HelpIcon size={19} />} title="Your reports" subtitle="Problems you reported, and what came of them" onPress={() => router.push("/account/reports")} />
          <Row title={<T style={{ color: c.owe, fontFamily: font.semibold, fontSize: 16 }}>Log out</T>} testID="log-out" chevron={false}
            left={<IconWell bg={c.ballSoft}><LogoutIcon size={19} color={c.owe} /></IconWell>}
            onPress={() => Alert.alert("Log out", "You'll need a WhatsApp code to log in again.", [
              { text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => void signOut() },
            ])} />
          <Row onPress={() => router.push("/account/delete")} testID="delete-account" left={<View style={{ width: 44, alignItems: "center" }}><TrashIcon size={18} color={c.muted} /></View>}
            title={<T style={{ color: c.muted, fontFamily: font.medium, fontSize: 15 }}>{p.deletion_requested_at ? "Account deletion requested" : "Delete account"}</T>} />
        </ListCard>
      </Body>
    </PavilionScreen>
  );
}

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * The email on your login (EmailRow.tsx). Adding or changing it needs a WhatsApp code first (the database
 * checks it too) and the link we email; only you see it. A new email can change your number 7 days after it's verified.
 */
function EmailRow({ p }: { p: ProfileData }) {
  const c = useColors();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [now] = useState(() => Date.now());
  const { email, email_pending: pending, email_trust: trust } = p;
  const canEdit = useQuery({ queryKey: keys.emailVerify, queryFn: loadEmailVerify, staleTime: 60 * 60_000 }).data === true;
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.profile });
  const run = async (fn: () => Promise<A.Result>, ok?: () => void) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.error) return setError(r.error);
    ok?.();
    await refresh();
  };
  const trustLater = p.email_confirmed && trust.trusted_from && new Date(trust.trusted_from).getTime() > now;
  const waitUntil = trust.next_allowed && new Date(trust.next_allowed).getTime() > now ? trust.next_allowed : null;
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 13, borderTopWidth: 1, borderTopColor: c.line, gap: 10 }} testID="email-row">
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <LabelMini>Email</LabelMini>
          <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 17 }}>{email ?? "Not added yet"}</T>
          {email ? <Chip tone={p.email_confirmed ? "green" : "gold"}>{p.email_confirmed ? "Verified" : "Not verified"}</Chip> : null}
          {!canEdit && !email && <T style={{ color: c.muted, fontSize: 12 }}>Adding an email is coming soon.</T>}
          {trustLater ? <T style={{ color: c.muted, fontSize: 12 }}>Can be used to change your number from {when.format(new Date(trust.trusted_from!))}.</T> : null}
          {!email && !pending && canEdit && <T style={{ color: c.muted, fontSize: 12.5 }}>You'll need it to change your number one day.</T>}
        </View>
        {canEdit && !editing && !waitUntil && (
          <SmallButton primary={!email} title={email ? "Change" : "Add & verify"} testID="email-edit"
            onPress={() => { setEditing(true); setError(null); setNotice(null); setFresh(!!trust.fresh); }} />
        )}
      </View>
      {pending && !editing && (
        <View style={{ borderRadius: 16, backgroundColor: c.goldSoft, paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
          <T style={{ color: c.goldInk, fontSize: 14, lineHeight: 20 }}>
            {email
              ? `For your safety we sent two links: one to ${pending} and one to your current email, ${email}. Tap both within an hour to finish (check spam too). Until then your email stays ${email}.`
              : `We sent a link to ${pending}. Tap it within an hour to confirm (check spam too).`}
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
            <Pressable onPress={() => void run(() => A.resendEmail(pending), () => setNotice(email ? "Sent again: two new links. Use these; the old ones no longer work." : "Sent again. Use the new link; the old one no longer works."))}
              disabled={busy} accessibilityRole="button">
              <Text style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>{busy ? "Sending…" : email ? "Send the links again" : "Send the link again"}</Text>
            </Pressable>
            <Pressable onPress={() => void run(A.cancelEmailChange)} disabled={busy} accessibilityRole="button">
              <Text style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>Cancel change</Text>
            </Pressable>
          </View>
          {notice ? <T style={{ color: c.goldInk, fontSize: 14 }}>{notice}</T> : null}
          {email ? <T style={{ color: c.goldInk, fontSize: 12 }}>Lost access to {email}? Email hello@cricsplit.com and we'll check and fix it.</T> : null}
        </View>
      )}
      {waitUntil && canEdit ? <T style={{ color: c.muted, fontSize: 12 }}>Changed recently. You can change it again from {when.format(new Date(waitUntil))}.</T> : null}
      {editing && !fresh && (
        <View style={{ gap: 8 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>{email ? "Changing" : "Adding"} your email needs a WhatsApp code first, so nobody who borrows your phone can add theirs.</T>
          <ConfirmItsYou phone={p.phone} title="Confirm it's you" codeLabel="Enter the code to change your email" onConfirmed={() => setFresh(true)} />
          <SmallButton title="Cancel" onPress={() => setEditing(false)} />
        </View>
      )}
      {editing && fresh && (
        <View style={{ gap: 8 }}>
          <Field label={email ? "New email" : "Your email"} value={value} onChangeText={setValue} placeholder="you@example.com" keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} autoComplete="email" testID="new-email" />
          <Hint>We'll email you a link to confirm it. Only you can see your email.</Hint>
          <ErrorText>{error}</ErrorText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SmallButton primary title="Send link" busy={busy} testID="email-send"
              onPress={() => void run(() => A.setEmail(value, email), () => { setEditing(false); setValue(""); })} />
            <SmallButton title="Cancel" disabled={busy} onPress={() => setEditing(false)} />
          </View>
        </View>
      )}
      {!editing && error ? <ErrorText>{error}</ErrorText> : null}
    </View>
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
      <View style={{ gap: 6 }}>
        <Field label="Name" value={name} onChangeText={(t) => { setName(t); setSaved(false); }} maxLength={LIMITS.playerName} testID="profile-name" />
        <Hint>{HINTS.playerName}</Hint>
      </View>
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
