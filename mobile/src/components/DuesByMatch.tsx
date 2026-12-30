import { router } from "expo-router";
import { Linking, ScrollView, View } from "react-native";
import { owesLine, type CollectingMatch, type MatchDueRow } from "@shared/dues-by-match";
import type { MatchProgress } from "@shared/matches";
import { formatRupees } from "@shared/money/split";
import { payBackReady } from "@shared/payback";
import { reminderText, waLink } from "@shared/share";
import { CONFIG } from "@/lib/config";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { WhatsAppIcon } from "./icons";
import { Amount, Avatar, Card, ListCard, Row, SmallButton, T } from "./pavilion";
import { Press } from "./Press";

/**
 * Dues by match (owner, 11 Dec 2026; DuesByMatch.tsx on the website): with two or more matches being collected, chips
 * pick one, and its list shows who still owes for it and who the team owes for it.
 */
export function DuesMatchChips({ matches, selected, onPick }: { matches: CollectingMatch[]; selected: string | null; onPick: (id: string | null) => void }) {
  const c = useColors();
  const chip = (label: string, on: boolean, id: string | null) => (
    <Press key={id ?? "all"} onPress={() => onPick(id)} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`dues-chip-${id ?? "all"}`}
      style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: "center", backgroundColor: on ? c.ink : c.wash }}>
      <T style={{ color: on ? c.card : c.ink, fontFamily: font.semibold, fontSize: 14 }}>{label}</T>
    </Press>
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Dues for which match"
      contentContainerStyle={{ gap: 8, paddingBottom: 12 }} accessibilityRole="tablist">
      {chip("All matches", !selected, null)}
      {matches.map((m) => chip(m.label, selected === m.match_id, m.match_id))}
    </ScrollView>
  );
}

export function MatchDuesList({ teamId, teamName, rows, people, owedTotal, collectorHolding, progress }: {
  teamId: string;
  teamName: string;
  rows: MatchDueRow[];
  people: Map<string, { full_name: string; avatar_url: string | null; phone: string | null; net_paise: number }>;
  /** What the team owes each player in all (Pay back waits until the collector holds that much). */
  owedTotal: Map<string, number>;
  collectorHolding: number;
  progress: MatchProgress | undefined;
}) {
  const c = useColors();
  const still = rows.filter((r) => r.kind === "owes").length;
  return (
    <>
      {progress && progress.due_paise > 0 && (
        <T style={{ marginBottom: 8, color: c.muted, fontSize: 14 }} testID="match-dues-summary">
          <T style={{ fontFamily: font.semibold }}>{formatRupees(progress.paid_paise)}</T>
          {` of ${formatRupees(progress.due_paise)} collected${still > 0 ? ` | ${still} still to pay` : " | everyone has paid"}`}
        </T>
      )}
      {rows.length === 0 ? (
        <Card style={{ padding: 16 }}><T style={{ color: c.muted, fontSize: 14 }}>Nothing left to collect or pay back for this match.</T></Card>
      ) : (
        <ListCard label="Dues for this match">
          <View testID="match-dues">
            {rows.map((r, i) => {
              const p = people.get(r.player_id);
              const name = p?.full_name ?? "Former player";
              const remind = r.kind === "owes" && p?.phone && p.net_paise > 0
                ? waLink(reminderText(CONFIG.site, { name, teamName, amountPaise: p.net_paise }), p.phone.replace(/\D/g, ""))
                : null;
              const ready = r.kind === "owed" && payBackReady(collectorHolding, owedTotal.get(r.player_id) ?? r.amount_paise).ready;
              return (
                <Row key={`${r.kind}-${r.player_id}`} first={i === 0} chevron={false} left={<Avatar name={name} src={p?.avatar_url} size={40} top />}
                  title={name} subtitle={r.kind === "owes" ? owesLine(r) : "Team owes them for this match"}
                  right={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Amount text={formatRupees(r.amount_paise)} color={r.kind === "owes" ? c.owe : c.pitch} size={17} />
                      {remind && (
                        <Press onPress={() => Linking.openURL(remind)} accessibilityRole="button" accessibilityLabel={`Remind ${name} on WhatsApp`} hitSlop={6}
                          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.turf, alignItems: "center", justifyContent: "center" }}>
                          <WhatsAppIcon size={20} color={c.pitch} />
                        </Press>
                      )}
                    </View>
                  }>
                  {r.kind === "owed" && (
                    <View style={{ paddingLeft: 54 }}>
                      {ready
                        ? <SmallButton primary title="Pay back" onPress={() => router.push(`/team/${teamId}/payments`)} />
                        : <View style={{ opacity: 0.5 }}><SmallButton title="Pay back" testID="payback-later"
                            accessibilityLabel={`Pay back ${name} later: not enough team money in hand yet`} onPress={() => router.push(`/team/${teamId}/payments`)} /></View>}
                    </View>
                  )}
                </Row>
              );
            })}
          </View>
        </ListCard>
      )}
    </>
  );
}
