import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Image, Modal, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { shortDate } from "@shared/format";
import { GRADE_LABELS, payTime, PROVISIONAL_BELOW, streakText, type Grade } from "@shared/money/payScore";
import { playerTypesLabel } from "@shared/profile";
import { loadPlayerCard, type PlayerCardData } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { photoOf } from "./ground";
import { CloseIcon, Seal } from "./icons";
import { Avatar, GradeBadge, ModalBackdrop, SkyButton, T } from "./pavilion";
import { Press } from "./Press";

const ROLES: Record<string, string> = { captain: "Captain", treasurer: "Treasurer" };
/** The stadium photo's height for each unit of width. */
const PHOTO_SHAPE = 1104 / 780;
const PHOTO_H = 158;

/**
 * A teammate's card (website src/components/PlayerCard.tsx, new look 24 Dec 2026): the ground, his photo, name, Verified seal, role and
 * player type, his Form in a ring that fills with the share paid on time, and when he last played for this team. Nothing private: no
 * phone, UPI ID or email.
 */
function CardBody({ p, width, onPhoto }: { p: PlayerCardData; width: number; onPhoto: () => void }) {
  const c = useColors();
  const grade = p.pay_grade as Grade | null;
  const streak = p.streak ?? 0;
  const onTime = p.on_time_pct ?? 0;
  const photoH = Math.max(PHOTO_H, width * PHOTO_SHAPE);
  const facts = [["Matches", String(p.dues_count)], ["On Time", `${onTime}%`], ["Pay Time", payTime(p.avg_days_to_pay)]];
  return (
    <>
      <View style={{ height: PHOTO_H, overflow: "hidden" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Image source={photoOf("stadium", c)} resizeMode="cover" style={{ position: "absolute", left: 0, width, height: photoH, top: (PHOTO_H - photoH) * 0.62 }} />
      </View>
      <View style={{ marginTop: -54, paddingHorizontal: 20, paddingBottom: 22, alignItems: "center" }}>
        <View style={{ borderRadius: 48, padding: 4, backgroundColor: c.card1, boxShadow: "0px 10px 24px -10px rgba(8,16,28,0.6)" }}>
          {p.avatar_url
            ? <Press onPress={onPhoto} accessibilityRole="button" accessibilityLabel={`Open ${p.full_name}'s photo`} testID="player-card-photo">
                <Avatar name={p.full_name} src={p.avatar_url} size={88} />
              </Press>
            : <Avatar name={p.full_name} size={88} />}
        </View>
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ flexShrink: 1, textAlign: "center", color: c.ink, fontFamily: font.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 }}>{p.full_name}</Text>
          {p.verified ? <View accessible accessibilityRole="image" accessibilityLabel="Verified" testID="card-verified"><Seal size={21} /></View> : null}
        </View>
        <T style={{ marginTop: 2, color: c.muted, fontSize: 15, textAlign: "center" }}>
          {[p.role && ROLES[p.role], playerTypesLabel((p.player_types ?? []) as never)].filter(Boolean).join(", ") || "Player"}
        </T>
        <LinearGradient colors={[c.accent1, c.accent2]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }}
          style={{ marginTop: 18, alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 24, padding: 16 }}>
          <Ring pct={grade ? onTime : 0} back={c.accent2}><GradeBadge grade={grade} size={52} /></Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={1.3} style={{ color: "#fff", fontFamily: font.semibold, fontSize: 19, lineHeight: 26, letterSpacing: -0.2, textTransform: "capitalize" }}>{grade ? `${GRADE_LABELS[grade]} Form` : "New"}</Text>
            <T style={{ color: "rgba(255,255,255,0.9)", fontSize: 14, lineHeight: 20 }}>
              {!grade ? "No history yet. Rated after their first match"
                : p.dues_count < PROVISIONAL_BELOW ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
                : streak >= 2 ? streakText(streak)
                : `${onTime}% paid on time across ${p.dues_count} matches`}
            </T>
            {p.last_played ? (
              <View style={{ marginTop: 6, alignSelf: "flex-start", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 10, paddingVertical: 2 }}>
                <T maxFontSizeMultiplier={1.3} style={{ color: "#fff", fontFamily: font.semibold, fontSize: 13 }}>{`Last played ${shortDate(p.last_played)}`}</T>
              </View>
            ) : null}
          </View>
        </LinearGradient>
        {p.dues_count > 0 && (
          <View style={{ marginTop: 18, alignSelf: "stretch", flexDirection: "row" }}>
            {facts.map(([k, v], i) => (
              <View key={k} style={{ flex: 1, minWidth: 0, alignItems: "center", paddingHorizontal: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
                <T maxFontSizeMultiplier={1.2} style={{ color: c.muted, fontSize: 13 }}>{k}</T>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}
                  style={{ marginTop: 2, color: c.ink, fontFamily: font.semibold, fontSize: 18, lineHeight: 25, fontVariant: ["tabular-nums"] }}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </>
  );
}

/** The ring round the Form badge: white for the share paid on time. */
function Ring({ pct, back, children }: { pct: number; back: string; children: React.ReactNode }) {
  const r = 31.2, round = 2 * Math.PI * r;
  return (
    <View style={{ width: 66, height: 66, borderRadius: 33, alignItems: "center", justifyContent: "center", backgroundColor: back }}>
      <Svg width={66} height={66} viewBox="0 0 66 66" style={{ position: "absolute" }}>
        <Circle cx={33} cy={33} r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={3.5} />
        {pct > 0 ? <Circle cx={33} cy={33} r={r} fill="none" stroke="#fff" strokeWidth={3.5} strokeDasharray={`${(round * Math.min(100, pct)) / 100} ${round}`} transform="rotate(-90 33 33)" /> : null}
      </Svg>
      {children}
    </View>
  );
}

/**
 * A player's name you can tap (4z): opens his card over the screen. The card comes from
 * public.player_card: teammates only, never phone, UPI ID or email. Former players stay plain text (pass no playerId).
 */
export function PlayerName({ teamId, playerId, name, style, testID }: {
  teamId: string; playerId: string | null; name: string; style?: object; testID?: string;
}) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(width * 0.92, 390);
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
          <View accessibilityViewIsModal accessibilityLabel={`${name}'s card`} testID="player-card"
            style={{ alignSelf: "center", width: cardW, maxHeight: height * 0.88, borderRadius: 34, borderWidth: 1, borderColor: c.line, overflow: "hidden", backgroundColor: c.card2 }}>
            <LinearGradient colors={[c.sheet1, c.card2]} locations={[0, 0.6]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
              {card ? <CardBody p={card} width={cardW} onPhoto={() => setBig(true)} />
                : <T style={{ color: c.muted, fontSize: 14, textAlign: "center", paddingHorizontal: 56, paddingVertical: 40 }} accessibilityRole={error ? "alert" : "text"}>{error ?? "Loading…"}</T>}
            </ScrollView>
            <View style={{ position: "absolute", top: 12, right: 12 }}>
              <SkyButton label="Close card" onPress={() => setOpen(false)} testID="player-card-close"><CloseIcon size={20} color={c.ink} /></SkyButton>
            </View>
          </View>
        </ModalBackdrop>
        {big && card?.avatar_url ? (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", padding: 20 }} testID="player-photo-view">
            <Press onPress={() => setBig(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={{ position: "absolute", top: 52, right: 20 }}>
              <CloseIcon size={26} color="#fff" />
            </Press>
            <Image source={{ uri: card.avatar_url }} accessibilityLabel={`${card.full_name}'s photo`} style={{ width: "100%", aspectRatio: 1, borderRadius: 24 }} />
          </View>
        ) : null}
      </Modal>
    </>
  );
}
