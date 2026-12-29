import { useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import { GRADE_LABELS, PROVISIONAL_BELOW, streakText, type Grade } from "@shared/money/payScore";
import { playerTypesLabel } from "@shared/profile";
import { loadPlayerCard, type PlayerCardData } from "@/lib/data";
import { obs } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CloseIcon, FlameIcon } from "./icons";
import { Avatar, LabelMono, ModalBackdrop, ObsCard, ObsChip, T } from "./pavilion";

/** "Same day", "2.5 days" (average time to pay). */
export function payTime(days: number | null | undefined) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}

export type FormCardData = Omit<PlayerCardData, "avatar_url">;

/**
 * The Form card (website: src/components/PlayerCard.tsx FormCardBody): photo, name, player type and Form.
 * The Profile shows yours; tapping a teammate's name shows theirs. Nothing private: no phone, UPI ID or email.
 */
export function FormCardBody({ p, photo, you = true }: { p: FormCardData; photo: React.ReactNode; you?: boolean }) {
  const grade = p.pay_grade as Grade | null;
  const streak = p.streak ?? 0;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        {photo}
        <View style={{ flex: 1 }}>
          <T numberOfLines={1} style={{ color: obs.ink, fontFamily: font.semibold, fontSize: 22, letterSpacing: -0.4 }}>{p.full_name}</T>
          <T style={{ color: obs.muted, fontSize: 14 }}>{playerTypesLabel((p.player_types ?? []) as never) || "Player"}</T>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 22, minHeight: 28 }}>
        <LabelMono color={obs.muted}>Form</LabelMono>
        {streak >= 2 && <ObsChip><FlameIcon size={14} color="#ffc978" /><T maxFontSizeMultiplier={1.2} style={{ color: "#fff", fontFamily: font.semibold, fontSize: 12.5 }}>{streakText(streak)}</T></ObsChip>}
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
          : `Rated after ${you ? "your" : "their"} first match`}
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
    </>
  );
}

/**
 * A player's name you can tap (4z): opens his Form card over the screen. The card comes from
 * public.player_card: teammates only, never phone, UPI ID or email. Former players stay plain text (pass no playerId).
 */
export function PlayerName({ teamId, playerId, name, style, testID }: {
  teamId: string; playerId: string | null; name: string; style?: object; testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<PlayerCardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // His photo, large (section 32): tap it on the card.
  const [big, setBig] = useState(false);
  if (!playerId) return <T numberOfLines={1} style={style} testID={testID}>{name}</T>;

  async function show() {
    setError(null);
    setOpen(true);
    if (card) return;
    const row = await loadPlayerCard(teamId, playerId!).catch(() => null);
    if (!row) setError("Couldn't load the card. Please try again.");
    else setCard(row);
  }

  return (
    <>
      <T numberOfLines={1} style={style} accessibilityRole="button" accessibilityHint="Shows their Form card" onPress={() => void show()} testID={testID}>{name}</T>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <ModalBackdrop onClose={() => setOpen(false)}>
          <View accessibilityViewIsModal accessibilityLabel={`${name}'s card`} testID="player-card">
            <ObsCard overlap={false}>
              {card ? <FormCardBody p={card} you={false} photo={card.avatar_url
                ? <Pressable onPress={() => setBig(true)} accessibilityRole="button" accessibilityLabel={`Open ${card.full_name}'s photo`} testID="player-card-photo">
                    <Avatar name={card.full_name} src={card.avatar_url} size={56} />
                  </Pressable>
                : <Avatar name={card.full_name} src={card.avatar_url} size={56} />} />
                : <T style={{ color: obs.muted, textAlign: "center", paddingVertical: 24 }} accessibilityRole={error ? "alert" : "text"}>{error ?? "Loading…"}</T>}
              <Pressable onPress={() => setOpen(false)} accessibilityRole="button" testID="player-card-close"
                style={{ marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", paddingVertical: 10, alignItems: "center" }}>
                <T style={{ color: obs.ink, fontFamily: font.semibold, fontSize: 14 }}>Close</T>
              </Pressable>
            </ObsCard>
          </View>
        </ModalBackdrop>
        {big && card?.avatar_url ? (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", padding: 20 }} testID="player-photo-view">
            <Pressable onPress={() => setBig(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={{ position: "absolute", top: 52, right: 20 }}>
              <CloseIcon size={26} color="#fff" />
            </Pressable>
            <Image source={{ uri: card.avatar_url }} accessibilityLabel={`${card.full_name}'s photo`} style={{ width: "100%", aspectRatio: 1, borderRadius: 24 }} />
          </View>
        ) : null}
      </Modal>
    </>
  );
}
