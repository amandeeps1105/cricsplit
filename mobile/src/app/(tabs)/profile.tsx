import { useQuery } from "@tanstack/react-query";
import { emailSupport } from "@/lib/links";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, Image, Modal, Platform, Pressable, Text, View } from "react-native";
import { HINTS, LIMITS } from "@shared/text-rules";
import { APP_INFO } from "@shared/app";
import { formatPhone } from "@shared/format";
import { GRADE_HINTS, GRADE_LABELS, GRADES, type Grade } from "@shared/money/payScore";
import { PLAYER_TYPES, playerTypesLabel, UPI_PATTERN } from "@shared/profile";
import { PROVISIONAL_BELOW, streakText } from "@shared/money/payScore";
import { Board, Fold, Ground, GroundHead, GroundSheet, IconTile, PhotoLine, useFoldGroup } from "@/components/ground";
import { payTime } from "@/components/PlayerCard";
import { tap } from "@/lib/haptics";
import { HeaderBell } from "@/components/HeaderBell";
import { AlertIcon, BellIcon, ChartIcon, CloseIcon, ChevronIcon, DocIcon, FlameIcon, GridIcon, HelpIcon, LockIcon, LogoutIcon, MailIcon, MoonIcon, PhoneIcon, ShieldIcon, SunIcon, PlusIcon, TrashIcon, UserIcon } from "@/components/icons";
import { Avatar, Button, Card, Chip, ErrorText, Field, GradeBadge, Hint, Loading, Note, PavilionScreen, SectionTitle, SmallButton, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { removeAvatar, saveProfile, uploadAvatar } from "@/lib/actions";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { loadEmailVerify, loadProfile, type ProfileData } from "@/lib/data";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { PushSettings } from "@/components/PushSettings";
import { useColors, useTheme, type ThemeMode } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";

/**
 * Profile (website src/app/profile/(tab)/page.tsx, Under Lights): the rope photo with your photo, name, player types, Form (a link to
 * What Form Means) and streak; your record on the strip; then four sections that open one at a time (Your Details, Login Details,
 * Appearance, What Form Means), Help & account, and Log out / Delete account.
 */
export default function Profile() {
  const c = useColors();
  const { signOut } = useAppSession();
  const { open: openParam } = useLocalSearchParams<{ open?: string }>();
  const q = useQuery({ queryKey: keys.profile, queryFn: loadProfile });
  useScreenTiming("/app/profile", !!q.data);
  const folds = useFoldGroup<"details" | "login" | "appearance" | "push" | "form">(openParam === "form" ? "form" : openParam === "details" ? "details" : null);
  // Home's "Your Form" opens What Form Means (owner, 26 Dec 2026), even when Profile is already open.
  useEffect(() => { if (openParam === "form" || openParam === "details") folds.open(openParam); }, [openParam]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Profile" eyebrow="Your Form and details" />;
  const p = q.data;
  const grade = p.pay_grade as Grade | null;
  const played = p.dues_count;
  const line = { color: c.ink, opacity: 0.85 };

  return (
    <PavilionScreen flush testID="profile-screen" onRefresh={() => q.refetch()} skyHeight={0}>
      <Ground photo="rope" height={92.31} room={80} top={<>
        <GroundHead space={[60, 181]} bell={<HeaderBell />}>
          {/* The photo starts level with the name, however long the text beside it is (owner, 24 Dec 2026). */}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16, paddingTop: 12 }} testID="form-card">
            <Photo p={p} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ color: c.ink, fontFamily: font.medium, fontSize: 32, lineHeight: 35, letterSpacing: -1.4 }} testID="profile-heading">{p.full_name}</Text>
              <PhotoLine style={[line, { marginTop: 2 }]}>{playerTypesLabel((p.player_types ?? []) as never) || "Player"}</PhotoLine>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }} testID="profile-form">
                <PhotoLine style={line}>Form : </PhotoLine>
                {grade ? <View style={{ marginRight: 6 }}><GradeBadge grade={grade} size={26} /></View> : null}
                <Pressable onPress={() => folds.open("form")} accessibilityRole="link" hitSlop={8}
                  accessibilityLabel={`${grade ? GRADE_LABELS[grade] : "Not rated yet"}: what Form means`} testID="form-link">
                  <PhotoLine style={[line, { textDecorationLine: "underline" }]}>{grade ? GRADE_LABELS[grade] : "Not rated yet"}</PhotoLine>
                </Pressable>
              </View>
              {!grade ? <T style={{ fontSize: 14, color: c.ink, opacity: 0.85 }}>Rated after your first match</T>
                : played < PROVISIONAL_BELOW ? <T style={{ fontSize: 14, color: c.ink, opacity: 0.85 }}>Based on {played} match{played === 1 ? "" : "es"} so far</T> : null}
              {(p.streak ?? 0) >= 2 ? (
                <View style={{ marginTop: 2, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <FlameIcon size={15} color={c.ink} /><T style={{ fontSize: 14, fontFamily: font.semibold }}>{streakText(p.streak)}</T>
                </View>
              ) : null}
            </View>
          </View>
        </GroundHead>
        <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
          <Board label="Your record" facts={[
            { label: "Matches", value: String(played) },
            { label: "On Time", value: played > 0 ? `${p.on_time_pct ?? 0}%` : "–" },
            { label: "Pay Time", value: payTime(p.avg_days_to_pay) },
          ]} />
        </View>
      </>}>
        <GroundSheet>
          <Card style={{ overflow: "hidden" }}>
            <Fold icon={<UserIcon size={20} color={folds.isOpen("details") ? "#fff" : c.ink} />} title="Your Details" hint="Name, player type, UPI ID"
              open={folds.isOpen("details")} onToggle={() => folds.toggle("details")} testID="fold-details">
              <Details p={p} />
            </Fold>
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Fold icon={<LockIcon size={20} color={folds.isOpen("login") ? "#fff" : c.ink} />} title="Login Details" hint="Number and email"
              open={folds.isOpen("login")} onToggle={() => folds.toggle("login")} testID="fold-login">
              <View>
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: 16 }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <LabelMini>Mobile number</LabelMini>
                    <T style={{ fontFamily: font.semibold }}>{p.phone ? formatPhone(p.phone.replace(/\D/g, "")) : "Not added yet"}</T>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                      {p.phone ? <Chip tone="green">Verified</Chip> : null}
                      <T style={{ color: c.muted, fontSize: 12.5 }}>Log in with a WhatsApp code. Others see it masked.</T>
                    </View>
                  </View>
                  <SmallButton title="Change" onPress={() => router.push("/account/number")} testID="change-number" />
                </View>
                <EmailRow p={p} />
              </View>
            </Fold>
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Fold icon={<SunIcon size={20} color={folds.isOpen("appearance") ? "#fff" : c.ink} />} title="Appearance" hint="Day, night, or follow the phone"
              open={folds.isOpen("appearance")} onToggle={() => folds.toggle("appearance")} testID="fold-appearance">
              <Appearance />
            </Fold>
            <View style={{ height: 1, backgroundColor: c.line }} />
            {Platform.OS !== "web" && (
              <>
                <Fold icon={<BellIcon size={20} color={folds.isOpen("push") ? "#fff" : c.ink} />} title="Notifications" hint="What pops up on this phone"
                  open={folds.isOpen("push")} onToggle={() => folds.toggle("push")} testID="fold-push">
                  {folds.isOpen("push") ? <PushSettings /> : null}
                </Fold>
                <View style={{ height: 1, backgroundColor: c.line }} />
              </>
            )}
            <Fold icon={<ChartIcon size={20} color={folds.isOpen("form") ? "#fff" : c.ink} />} title="What Form Means" hint="How quickly you pay"
              open={folds.isOpen("form")} onToggle={() => folds.toggle("form")} testID="fold-form">
              <View style={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: 16 }} testID="form-list">
                {GRADES.map((g, i) => (
                  <View key={g} style={[{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 10 },
                    g === grade ? { borderRadius: 16, backgroundColor: c.dark ? "rgba(242,244,247,0.06)" : "rgba(11,15,20,0.06)" } : { borderTopWidth: i ? 1 : 0, borderTopColor: c.line }]}>
                    <GradeBadge grade={g} size={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontFamily: font.semibold, textTransform: "capitalize" }}>{GRADE_LABELS[g]}{g === grade ? " (You)" : ""}</T>
                      <T style={{ color: c.muted, fontSize: 14 }}>{GRADE_HINTS[g]}</T>
                    </View>
                  </View>
                ))}
                <Hint style={{ paddingHorizontal: 10, paddingTop: 12 }}>
                  Late means more than 3 days after the match is finalized. A payment counts from the moment you submit it, even while it's In Review. A payment
                  marked "not received" counts as late. Recent matches count most, so you can always improve.
                </Hint>
              </View>
            </Fold>
          </Card>

          <SectionTitle>Help & account</SectionTitle>
          <Card style={{ paddingHorizontal: 18 }}>
            <LinkRow first icon={<HelpIcon size={20} color={c.ink} />} title="Help & FAQs" onPress={() => router.push("/help")} />
            <LinkRow icon={<MailIcon size={20} color={c.ink} />} title="Support" subtitle={APP_INFO.supportEmail} onPress={emailSupport} />
            <LinkRow icon={<ShieldIcon size={20} color={c.ink} />} title="Privacy Notice" onPress={() => router.push("/legal/privacy")} />
            <LinkRow icon={<DocIcon size={20} color={c.ink} />} title="Terms of Service" onPress={() => router.push("/legal/terms")} />
            <LinkRow icon={<PhoneIcon size={20} color={c.ink} />} title="Your Logins" subtitle="Where you're logged in, and logging out the others" onPress={() => router.push("/account/logins")} />
            <LinkRow icon={<AlertIcon size={20} color={c.ink} />} title="Your Reports" subtitle="Problems you reported, and what came of them" onPress={() => router.push("/account/reports")} />
            {p.is_admin ? <LinkRow icon={<GridIcon size={20} color={c.ink} />} title="Admin" subtitle="All teams and players" onPress={() => router.push("/admin")} testID="admin-link" /> : null}
          </Card>

          <View style={{ marginTop: 18, flexDirection: "row", gap: 10 }}>
            <Pressable testID="log-out" accessibilityRole="button"
              onPress={() => Alert.alert("Log out", "You'll need a WhatsApp code to log in again.", [
                { text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => void signOut() },
              ])}
              style={({ pressed }) => [ghost(c), { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
              <LogoutIcon size={19} color={c.ink} /><Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 16 }}>Log Out</Text>
            </Pressable>
            <Pressable onPress={() => router.push("/account/delete")} testID="delete-account" accessibilityRole="button"
              style={({ pressed }) => [ghost(c), { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
              <TrashIcon size={19} color={c.owe} />
              <Text numberOfLines={1} style={{ flexShrink: 1, color: c.owe, fontFamily: font.bold, fontSize: 16 }}>{p.deletion_requested_at ? "Deletion Requested" : "Delete Account"}</Text>
            </Pressable>
          </View>
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

const ghost = (c: ReturnType<typeof useColors>) => ({ flex: 1, minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card,
  flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: 8, paddingHorizontal: 12 });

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
    <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: c.line, gap: 10 }} testID="email-row">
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

/** One line of "Help & account": icon, name, and what's behind it. */
function LinkRow({ icon, title, subtitle, onPress, first, testID }: { icon: React.ReactNode; title: string; subtitle?: string; onPress: () => void; first?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID}
      style={({ pressed }) => ({ minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1,
        borderTopWidth: first ? 0 : 1, borderTopColor: c.line })}>
      <IconTile>{icon}</IconTile>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontFamily: font.semibold }}>{title}</T>
        {subtitle ? <T style={{ color: c.muted, fontSize: 14 }}>{subtitle}</T> : null}
      </View>
      <ChevronIcon size={18} color={c.muted} />
    </Pressable>
  );
}

/** Auto / Light / Dark (the website's Appearance card), saved on this phone. */
function Appearance() {
  const c = useColors();
  const { mode, setMode } = useTheme();
  // The pill moves the moment it's tapped; the new colours (a redraw of every screen) follow on the next frame, so
  // the tap never looks ignored (owner, 17 Dec).
  const [picked, setPicked] = useState<ThemeMode | null>(null);
  const shown = picked ?? mode;
  const pick = (m: ThemeMode) => {
    if (m === shown) return;
    setPicked(m);
    requestAnimationFrame(() => setTimeout(() => setMode(m), 0));
  };
  const items: { id: ThemeMode; label: string; icon: (color: string) => React.ReactNode }[] = [
    { id: "auto", label: "Auto", icon: (k) => <PhoneIcon size={17} color={k} /> },
    { id: "light", label: "Light", icon: (k) => <SunIcon size={17} color={k} /> },
    { id: "dark", label: "Dark", icon: (k) => <MoonIcon size={17} color={k} /> },
  ];
  return (
    <View style={{ padding: 14, gap: 10 }} testID="appearance">
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", backgroundColor: c.wash, borderRadius: 18, padding: 4, gap: 4 }}>
        {items.map((it) => {
          const on = shown === it.id;
          return (
            <Pressable key={it.id} onPress={() => pick(it.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} testID={`theme-${it.id}`}
              style={({ pressed }) => [{ flex: 1, minHeight: 46, borderRadius: 14, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center",
                opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
                on && { backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2 }]}>
              {it.icon(on ? c.ink : c.muted)}
              <Text style={{ color: on ? c.ink : c.muted, fontFamily: on ? font.semibold : font.medium, fontSize: 15 }}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <T style={{ color: c.muted, fontSize: 12.5 }}>{shown === "auto" ? "Follows your phone. Saved on this device." : "Saved on this device."}</T>
    </View>
  );
}

/**
 * Your photo (website ProfilePhoto, APP-ROUND 32): tap it and it opens large with Remove and Change Photo; the + picks one. After
 * cropping it says Saving, then Updated, or Not Saved with Try Again.
 */
function Photo({ p }: { p: ProfileData }) {
  const c = useColors();
  const [viewing, setViewing] = useState(false);
  const [state, setState] = useState<"saving" | "removing" | "updated" | "removed" | "failed" | null>(null);
  const [lastUri, setLastUri] = useState<string | null>(null);
  const busy = state === "saving" || state === "removing";
  const after = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.profile }),
    queryClient.invalidateQueries({ queryKey: keys.home }),
  ]);
  async function upload(uri: string) {
    setLastUri(uri);
    setState("saving");
    const r = await uploadAvatar(p.id, uri, p.avatar_url);
    if (r.error) { setState("failed"); return; }
    await after();
    setState("updated");
    setTimeout(() => setState((s) => (s === "updated" ? null : s)), 2500);
  }
  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (res.canceled || !res.assets[0]) return;
    setViewing(false);
    await upload(res.assets[0].uri);
  }
  async function remove() {
    setState("removing");
    const r = await removeAvatar(p.avatar_url);
    if (r.error) { setState(null); return Alert.alert("Photo", r.error); }
    await after();
    setViewing(false);
    setState("removed");
    setTimeout(() => setState((s) => (s === "removed" ? null : s)), 2500);
  }
  const status = state === "saving" ? "Saving…" : state === "updated" ? "Updated" : state === "removed" ? "Photo removed" : state === "failed" ? "Not Saved" : null;
  return (
    <View style={{ marginTop: 3, alignItems: "center", gap: 4 }}>
      <View style={{ opacity: busy ? 0.5 : 1 }}>
        <Pressable onPress={() => (p.avatar_url ? setViewing(true) : void pick())} disabled={busy} accessibilityRole="button"
          accessibilityLabel={p.avatar_url ? "View your photo" : "Add photo"} testID="photo">
          <Avatar name={p.full_name} src={p.avatar_url} size={79} />
        </Pressable>
        <Pressable onPress={() => void pick()} disabled={busy} accessibilityRole="button" accessibilityLabel={p.avatar_url ? "Change photo" : "Add photo"} hitSlop={8}
          testID="photo-add" style={{ position: "absolute", right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
          <PlusIcon size={14} strokeWidth={2.4} color={c.ctaInk} />
        </Pressable>
      </View>
      {status ? (
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", maxWidth: 110 }} testID="photo-status">
          <T style={{ fontSize: 12.5, fontFamily: font.semibold, color: state === "failed" ? c.owe : state === "updated" || state === "removed" ? c.pitch : c.muted, textAlign: "center" }}>{status}</T>
          {state === "failed" && lastUri ? (
            <Pressable onPress={() => void upload(lastUri)} accessibilityRole="button" hitSlop={8} testID="photo-retry">
              <T style={{ fontSize: 12.5, fontFamily: font.semibold, textDecorationLine: "underline" }}>Try Again</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Modal visible={viewing && !!p.avatar_url} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setViewing(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", padding: 20 }} testID="photo-view">
          <Pressable onPress={() => setViewing(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={{ position: "absolute", top: 52, right: 20 }}>
            <CloseIcon size={26} color="#fff" />
          </Pressable>
          {p.avatar_url ? <Image source={{ uri: p.avatar_url }} accessibilityLabel={`${p.full_name}'s photo`} style={{ width: "100%", aspectRatio: 1, borderRadius: 24 }} /> : null}
          <View style={{ marginTop: 20, flexDirection: "row", gap: 10 }}>
            <Pressable onPress={() => void remove()} disabled={busy} accessibilityRole="button" testID="photo-remove"
              style={{ flex: 1, minHeight: 52, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontFamily: font.semibold, fontSize: 16 }}>{state === "removing" ? "Removing…" : "Remove"}</Text>
            </Pressable>
            <Pressable onPress={() => void pick()} disabled={busy} accessibilityRole="button" testID="photo-change"
              style={{ flex: 1, minHeight: 52, borderRadius: 999, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#0b0f14", fontFamily: font.semibold, fontSize: 16 }}>Change Photo</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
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
    <View style={{ padding: 16, gap: 16 }} testID="details">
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
          Stored encrypted. Others see it masked ({p.upi_masked ?? "ab••••@okaxis"}); it's only used inside the QR code or the Copy button when someone pays you.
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
    </View>
  );
}
