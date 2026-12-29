import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import { paymentMethodLabel } from "@shared/upi";
import type { ActivityRow } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { AlertIcon, ArrowDownLeftIcon, CATEGORY_META, CheckIcon, ClockIcon, WalletIcon } from "./icons";
import { Amount, Card, Chip, IconWell, T } from "./pavilion";

const BallIcon = CATEGORY_META.balls.icon;
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
function dayLabel(key: string, today: string, yesterday: string) {
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" })
    .format(new Date(key + "T00:00:00Z"));
}

/**
 * Money events grouped by day, India time (src/app/dashboard/Activity.tsx): Home's latest few and the Activity
 * screen's full history. Includes waived and reduced fees with the reason (4p, W3 item 4).
 */
export function ActivityList({ rows, money = formatRupees }: { rows: ActivityRow[]; money?: (p: number) => string }) {
  const c = useColors();
  const [now] = useState(() => Date.now());
  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86400000).toISOString());
  const groups: { key: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const key = dayKey(r.at);
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.rows.push(r);
    else groups.push({ key, rows: [r] });
  }
  return (
    <Card style={{ paddingHorizontal: 16 }} testID="activity-list">
      {groups.map((g, gi) => (
        <View key={g.key} style={gi ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
          <T style={{ paddingTop: 14, paddingBottom: 4, color: c.muted, fontSize: 14, fontFamily: font.semibold }}>{dayLabel(g.key, today, yesterday)}</T>
          {g.rows.map((r, i) => <ActivityItem key={`${r.kind}-${r.at}-${i}`} r={r} first={i === 0} money={money} />)}
        </View>
      ))}
    </Card>
  );
}

function ActivityItem({ r, first, money }: { r: ActivityRow; first: boolean; money: (p: number) => string }) {
  const c = useColors();
  const how = r.method ? paymentMethodLabel({ method: r.method, pay_app: r.pay_app }) : "";
  const toMatch = () => router.push(r.match_id ? `/match/${r.match_id}` : `/team/${r.team_id}`);
  const v = {
    due: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: r.team_name, chip: null, color: c.owe, go: toMatch },
    in_review: { icon: <ClockIcon size={20} />, title: "You paid", sub: `${r.team_name}${how ? ` | ${how}` : ""}`, chip: <Chip tone="gold">In Review</Chip>,
      color: c.ink, go: () => router.push(`/team/${r.team_id}/pay`) },
    paid: { icon: <CheckIcon size={20} />, title: "Payment approved", sub: `${r.team_name}${how ? ` | ${how}` : ""}`, chip: <Chip tone="green">Paid</Chip>,
      color: c.pitch, go: () => router.push(`/team/${r.team_id}/pay`) },
    not_received: { icon: <AlertIcon size={20} />, title: "Marked not received", sub: `${r.team_name}${how ? ` | ${how}` : ""}`,
      chip: <Chip tone="red">Not received</Chip>, color: c.ink, go: () => router.push(`/team/${r.team_id}/pay`) },
    paid_back: { icon: <ArrowDownLeftIcon size={20} />, title: "Paid back to you", sub: r.team_name, chip: <Chip tone="green">Received</Chip>,
      color: c.pitch, go: () => router.push(`/team/${r.team_id}/pay`) },
    to_approve: { icon: <WalletIcon size={20} />, title: `${r.who ?? "A player"} paid`, sub: `${r.team_name}${how ? ` | ${how}` : ""}`,
      chip: <Chip tone="gold">To approve</Chip>, color: c.ink, go: () => router.push(`/team/${r.team_id}/payments`) },
    waived: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: `${r.team_name} | fee waived${r.note ? `: ${r.note}` : ""}`,
      chip: <Chip tone="gold">Waived</Chip>, color: c.muted, go: toMatch },
    reduced: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: `${r.team_name} | fee reduced${r.note ? `: ${r.note}` : ""}`,
      chip: <Chip tone="gold">Reduced</Chip>, color: c.muted, go: toMatch },
  }[r.kind];
  const showAmount = (r.kind !== "waived" && r.kind !== "reduced") || r.amount_paise > 0;
  return (
    <Pressable onPress={v.go} accessibilityRole="button" testID={`activity-${r.kind}`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 12,
        borderTopWidth: first ? 0 : 1, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <IconWell>{v.icon}</IconWell>
      <View style={{ flex: 1 }}>
        <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{v.title}</T>
        <T numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>{v.sub}</T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {showAmount ? (
          <Amount text={`${r.kind === "due" ? "Your share: " : r.kind === "reduced" ? "−" : ""}${money(r.amount_paise)}`} color={v.color} size={16} />
        ) : null}
        {v.chip}
      </View>
    </Pressable>
  );
}
