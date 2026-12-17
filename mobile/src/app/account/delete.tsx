import { useQuery } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { shortDate } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { CheckIcon } from "@/components/icons";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, Card, CompactHeader, ErrorText, Hint, Loading, PavilionScreen, SmallButton, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { loadDeletionCheck, loadProfile } from "@/lib/data";
import { emailSupport } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const KEY = ["deletionCheck"] as const;

/** Delete your account (src/app/profile/delete/page.tsx): what goes, what stays, a fresh WhatsApp code, then delete. */
export default function DeleteAccount() {
  const c = useColors();
  const { signOut } = useAppSession();
  const q = useQuery({ queryKey: KEY, queryFn: loadDeletionCheck });
  const profile = useQuery({ queryKey: keys.profile, queryFn: loadProfile });
  const [confirmed, setConfirmed] = useState(false);
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (q.data === null) return <Redirect href="/profile" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const check = q.data;
  const owes = check.teams.filter((t) => t.net > 0);
  const owed = check.teams.filter((t) => t.net < 0);
  const blocked = check.captain_of.length > 0;
  const fresh = confirmed || !!check.confirmed_until;
  const refresh = () => Promise.all([q.refetch(), queryClient.invalidateQueries({ queryKey: keys.profile })]);

  async function remove() {
    if (!ticked) return setError("Tick the box to confirm.");
    setBusy(true);
    setError(null);
    const r = await A.deleteMyAccount(profile.data?.avatar_url ?? null);
    setBusy(false);
    if ("error" in r) return setError(r.error);
    if (r.deleted) {
      // The login no longer exists; clear this phone's session too.
      Alert.alert("Your account has been deleted.");
      await signOut();
      return;
    }
    await refresh();
  }
  async function keep() {
    setBusy(true);
    const r = await A.cancelDeletion();
    setBusy(false);
    if (r.error) return Alert.alert("Couldn't do that", r.error);
    await refresh();
  }
  const para = (title: string, text: string) => (
    <View style={{ gap: 4 }}>
      <T style={{ fontFamily: font.bold, fontSize: 14, textTransform: "capitalize" }}>{title}</T>
      <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{text}</T>
    </View>
  );

  return (
    <PavilionScreen tabBar="profile" testID="delete-screen" skyHeight={200} bar={<CompactHeader title="Delete account" right={<HeaderBell />} />}>
      <Body style={{ gap: 16 }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9, marginTop: 8 }}>Delete your account</Text>
        <Card style={{ padding: 16, gap: 12 }}>
          {para("What gets erased", "Your name, mobile number, UPI ID, photo and player types, and your login. You'll be removed from every team.")}
          {para("What stays", "Past match amounts and payments stay, without your name (shown as \"Former player\"), so your teams' totals still add up.")}
          {para("What we remember for 12 months",
            "A scrambled fingerprint of your number, which can't be turned back into it. If a team gave up on money you owed and this number comes back within 12 months, that record and your Form come back with it, and the number can't do anything for 6 months unless you settle it. Otherwise it starts fresh; email us if you'd like your history back.")}
          {para("Signing up again", "This number can't sign up again for 30 days after you delete, and a number can be deleted at most twice in 12 months.")}
        </Card>

        {blocked && (
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.goldLine, backgroundColor: c.goldSoft, paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}>
            <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14 }}>First hand over captaincy of:</T>
            {check.captain_of.map((t) => (
              <Pressable key={t.team_id} onPress={() => router.push(`/team/${t.team_id}/squad`)} accessibilityRole="link">
                <T style={{ color: c.goldInk, fontSize: 14 }}>
                  <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>{t.name}</T> (open the team, then "Make captain" on another player)
                </T>
              </Pressable>
            ))}
          </View>
        )}

        {owes.length > 0 && (
          <Card style={{ padding: 16, gap: 6 }}>
            <T style={{ fontFamily: font.semibold, fontSize: 14 }}>Still open:</T>
            {owes.map((t) => t.held > 0 && t.balance <= 0 ? (
              <T key={t.team_id} style={{ color: c.muted, fontSize: 14 }}>You hold {formatRupees(t.net)} of {t.name}'s money. Hand it to the captain or treasurer.</T>
            ) : (
              <Pressable key={t.team_id} onPress={() => router.push(`/team/${t.team_id}/pay`)} accessibilityRole="link">
                <T style={{ color: c.muted, fontSize: 14 }}>You owe <T style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>{t.name}</T> {formatRupees(t.net)}.</T>
              </Pressable>
            ))}
            <T style={{ color: c.muted, fontSize: 14 }}>Your account is deleted automatically once this is settled, or your captain writes it off.</T>
          </Card>
        )}

        {owed.length > 0 && !check.requested_at && (
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.ball + "4d", backgroundColor: c.ballSoft, paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
            {owed.map((t) => <T key={t.team_id} style={{ color: c.owe, fontSize: 14 }}>{t.name} owes you {formatRupees(-t.net)}. Deleting your account gives this up.</T>)}
          </View>
        )}

        {check.requested_at ? (
          <Card style={{ padding: 16, gap: 8 }} testID="deletion-requested">
            <T style={{ fontFamily: font.bold }}>Deletion requested on {shortDate(check.requested_at.slice(0, 10))}</T>
            <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
              Your photo has been removed. The rest is erased by itself once everything above is settled. Changed your mind? You can keep your account.
            </T>
            <SmallButton title="Keep my account" busy={busy} onPress={() => void keep()} testID="keep-account" />
          </Card>
        ) : !blocked && !fresh ? (
          <View style={{ gap: 12 }}>
            <ConfirmItsYou phone={check.login_phone} title="1. Confirm it's you" codeLabel="Enter the code we just sent to confirm deleting your account"
              onConfirmed={() => setConfirmed(true)} />
            <Card style={{ padding: 16 }}>
              <T style={{ fontFamily: font.bold, fontSize: 14 }}>2. Delete</T>
              <T style={{ color: c.muted, fontSize: 14 }}>Available once you've confirmed.</T>
            </Card>
          </View>
        ) : !blocked ? (
          <Card style={{ padding: 16, gap: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <CheckIcon size={16} color={c.pitch} strokeWidth={2.4} />
              <T style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14 }}>Confirmed it's you. Finish within 10 minutes.</T>
            </View>
            <Pressable onPress={() => setTicked((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} testID="delete-tick"
              style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <View style={{ marginTop: 1, width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: ticked ? c.ball : c.line, backgroundColor: ticked ? c.ball : "transparent",
                alignItems: "center", justifyContent: "center" }}>
                {ticked ? <CheckIcon size={13} strokeWidth={3} color="#fff" /> : null}
              </View>
              <T style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                I understand my account will be deleted{owes.length > 0 ? " once what's open is settled" : ""}, and this can't be undone.
              </T>
            </Pressable>
            <ErrorText>{error}</ErrorText>
            <Pressable onPress={() => void remove()} disabled={busy} accessibilityRole="button" testID="delete-confirm"
              style={({ pressed }) => ({ minHeight: 52, borderRadius: 999, backgroundColor: c.ball, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1,
                transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Text style={{ color: "#fff", fontFamily: font.semibold, fontSize: 16, textTransform: "capitalize" }}>{busy ? "Deleting…" : owes.length > 0 ? "Request deletion" : "Delete my account"}</Text>
            </Pressable>
          </Card>
        ) : null}

        <Pressable onPress={emailSupport}>
          <Hint>Can't use the app any more? Email <Text style={{ textDecorationLine: "underline" }}>{APP_INFO.supportEmail}</Text> from anywhere and we'll do it for you.</Hint>
        </Pressable>
      </Body>
    </PavilionScreen>
  );
}
