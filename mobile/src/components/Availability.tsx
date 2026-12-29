import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ANSWER_LABEL, ANSWERS, clockTime, countsText, type Answer, type AvailabilityRow } from "@shared/availability";
import { longDate, shortDateTime } from "@shared/format";
import { ChevronIcon } from "@/components/icons";
import { Card, Chip, T } from "@/components/pavilion";
import { answerAvailability } from "@/lib/actions";
import { tick } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

export const ANSWER_TONE: Record<Answer, "green" | "gold" | "neutral"> = { in: "green", maybe: "gold", out: "neutral" };

/** Open "Who's playing" questions (W28), on Home and the team page (website `AvailabilityCards`). Tap one to answer or see everyone. */
export function AvailabilityCards({ rows, showTeam = false }: { rows: AvailabilityRow[]; showTeam?: boolean }) {
  const c = useColors();
  const [now] = useState(() => Date.now());
  if (rows.length === 0) return null;
  return (
    <View style={{ gap: 12 }} accessibilityLabel="Who's playing" testID="whos-playing">
      {rows.map((q) => {
        const open = now <= new Date(q.reply_by).getTime();
        const ask = open && !q.my_answer;
        return (
          <Pressable key={q.id} onPress={() => router.push(`/playing/${q.id}`)} accessibilityRole="button" testID={`playing-${q.id}`}
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.99 : 1 }] })}>
            <Card style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }, ask ? { borderColor: c.goldLine, backgroundColor: c.goldSoft } : null]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T style={{ fontFamily: font.semibold }}>{showTeam ? `${q.team_name} vs ${q.opponent}` : `Who's playing? vs ${q.opponent}`}</T>
                <T style={{ marginTop: 2, color: c.muted, fontSize: 14 }}>{longDate(q.match_date)}, {clockTime(q.start_time)}</T>
                <T style={{ marginTop: 2, color: c.muted, fontSize: 14, fontVariant: ["tabular-nums"] }}>
                  {countsText({ in: q.in_count, out: q.out_count, maybe: q.maybe_count, waiting: q.waiting_count })}
                </T>
                <View style={{ marginTop: 6, flexDirection: "row" }}>
                  {q.my_answer ? <Chip tone={ANSWER_TONE[q.my_answer]}>{`You: ${ANSWER_LABEL[q.my_answer]}`}</Chip>
                    : open ? <Chip tone="red">{`Are you playing? Reply by ${shortDateTime(q.reply_by)}`}</Chip>
                    : <Chip>You didn&apos;t reply</Chip>}
                </View>
              </View>
              <ChevronIcon size={18} color={c.muted} />
            </Card>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * In / Maybe / Out: one tap saves (website `AnswerButtons`). With `player`, the captain answers for someone else. The tap shows at
 * once (APP-ROUND 34); if it doesn't save, the button goes back and the reason stands under it.
 */
export function AnswerButtons({ question, answer, player, onSaved }: {
  question: string; answer: Answer | null; player?: { id: string; name: string }; onSaved: () => void;
}) {
  const c = useColors();
  const [tapped, setTapped] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Two quick taps save one after the other, so an older one that fails must not undo the newer.
  const latest = useRef(0);
  const shown = tapped ?? answer;
  async function pick(a: Answer) {
    tick();
    const mine = ++latest.current;
    const before = shown;
    setTapped(a);
    setError(null);
    const r = await answerAvailability(question, a, player?.id ?? null);
    if (mine !== latest.current) return;
    if (r.error) { setTapped(before); setError(r.error); return; }
    onSaved();
  }
  return (
    <View>
      <View accessibilityLabel={player ? `Answer for ${player.name}` : "Your answer"} style={{ flexDirection: "row", gap: player ? 8 : 10 }}>
        {ANSWERS.map((a) => {
          const on = shown === a.value;
          return (
            <Pressable key={a.value} onPress={() => void pick(a.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={player ? `${a.label} for ${player.name}` : a.label} testID={player ? `answer-${player.id}-${a.value}` : `answer-${a.value}`}
              style={({ pressed }) => ({ flex: 1, minHeight: player ? 44 : 76, borderRadius: player ? 999 : 26, borderWidth: 1,
                borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : c.card, alignItems: "center", justifyContent: "center",
                transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: player ? 15 : 19 }}>{a.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <T style={{ marginTop: 8, color: c.owe, fontSize: 14, textAlign: "center" }} accessibilityRole="alert">{error}</T> : null}
    </View>
  );
}
