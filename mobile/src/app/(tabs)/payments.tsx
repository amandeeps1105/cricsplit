import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import { paidForLabel, paidWhen, paymentStatus } from "@shared/payments";
import { HeaderBell } from "@/components/HeaderBell";
import { ChevronIcon } from "@/components/icons";
import {
  Body, Chip, EmptyState, HeroAmount, HeroHeader, LabelMono, ListCard, Loading, ObsCard, PavilionScreen, SectionTitle, T, TeamBadge, useCountUp,
} from "@/components/pavilion";
import { loadPaymentsTab, type WaiverRow } from "@/lib/data";
import { shortDate } from "@shared/format";
import { keys, refreshTeam } from "@/lib/query";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { MyProof } from "@/components/Proof";
import { ReportLink } from "@/components/ReportLink";
import { TakeBack } from "@/components/TakeBack";

/** The Payments tab (src/app/payments/page.tsx): what's left to pay, teams you collect for, your payments. */
export default function PaymentsTab() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.paymentsTab, queryFn: loadPaymentsTab });
  useScreenTiming("/app/payments", !!q.data);
  const shown = useCountUp(q.data?.owe ?? 0);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Payments" eyebrow="Pay and get paid" />;
  const { owing, owe, managed, toConfirm, mine, teams, paidFor, waivers } = q.data;
  // Payments and waived/reduced fees together, newest first (website src/app/payments/page.tsx).
  const list = [...mine.map((p) => ({ at: p.paid_at, p, w: null })), ...waivers.map((w) => ({ at: w.at, p: null, w }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  return (
    <PavilionScreen testID="payments-screen" onRefresh={() => q.refetch()}>
      <HeroHeader eyebrow="Pay and get paid" title="Payments" bell={<HeaderBell />} />
      <Body>
        <ObsCard>
          <LabelMono color={obs.muted}>{owe > 0 ? "Left to pay" : "Nothing left to pay"}</LabelMono>
          <View style={{ marginTop: 12 }}><HeroAmount paise={shown} size={48} color={owe > 0 ? obs.ink : obs.pitch} testID="left-to-pay" /></View>
          {owing.length > 0 ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              {owing.map((r) => (
                <Pressable key={r.team_id} onPress={() => router.push(`/team/${r.team_id}/pay`)} accessibilityRole="button" testID={`pay-${r.team_id}`}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, backgroundColor: "#f2f4f7", paddingHorizontal: 16, paddingVertical: 14,
                    transform: [{ scale: pressed ? 0.99 : 1 }], shadowColor: "#0b0f14", shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, elevation: 4 })}>
                  <T style={{ flex: 1, color: "#0b0f14", fontFamily: font.semibold }}>Pay {r.team_name}</T>
                  <T style={{ color: "#0b0f14", fontFamily: font.semibold, fontSize: 17 }}>{formatRupees(r.owe)}</T>
                </Pressable>
              ))}
            </View>
          ) : <T style={{ marginTop: 4, color: obs.pitch, fontFamily: font.semibold, fontSize: 14 }}>You're all paid up.</T>}
        </ObsCard>

        {managed.length > 0 && (
          <>
            <SectionTitle>Teams you collect for</SectionTitle>
            <View style={{ gap: 10 }}>
              {managed.map((t) => (
                <Pressable key={t.id} onPress={() => router.push(`/team/${t.id}/payments`)} accessibilityRole="button" testID={`collect-${t.id}`}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card,
                    paddingHorizontal: 16, paddingVertical: 14, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
                  <TeamBadge name={t.name} logoUrl={t.logo_url} size={40} />
                  <T style={{ flex: 1, fontFamily: font.bold }}>{t.name}</T>
                  {toConfirm.get(t.id) ? (
                    <View style={{ borderRadius: 999, backgroundColor: c.ball, paddingHorizontal: 10, paddingVertical: 2 }}>
                      <Text style={{ color: "#fff", fontFamily: font.bold, fontSize: 14 }}>{toConfirm.get(t.id)} In Review</Text>
                    </View>
                  ) : <T style={{ color: c.muted, fontSize: 14 }}>Up to date</T>}
                  <ChevronIcon size={18} color={c.muted} />
                </Pressable>
              ))}
            </View>
          </>
        )}

        <SectionTitle>Your payments</SectionTitle>
        {list.length === 0 ? (
          <EmptyState title="No payments yet">When you pay your team, it shows up here.</EmptyState>
        ) : (
          <ListCard label="Your payments">
            {list.map(({ p, w }, i) => w ? <Waiver key={`w-${w.match_id}`} w={w} first={i === 0} /> : p && (
              <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{teamName.get(p.team_id ?? "") ?? "Team"}</T>
                  <T style={{ color: c.muted, fontSize: 12 }}>
                    {p.direction === "out" ? "Paid back to you" : p.method === "cash" ? "Cash" : p.method === "write_off" ? "Written off" : "UPI"}, {paidWhen(p.paid_at)}
                  </T>
                  {paidForLabel(p, paidFor.get(p.id)) ? (
                    <T numberOfLines={1} testID="paid-for" style={{ color: c.muted, fontSize: 12 }}>{paidForLabel(p, paidFor.get(p.id))}</T>
                  ) : null}
                  {p.team_id ? <MyProof p={p} teamId={p.team_id} onChanged={() => void refreshTeam(p.team_id!, keys.paymentsTab)} /> : null}
                  {p.team_id && p.status === "claimed" && p.claimed_by_player && p.direction === "in" && (
                    <TakeBack paymentId={p.id} amountPaise={p.amount_paise} onDone={() => refreshTeam(p.team_id!, keys.paymentsTab)} />
                  )}
                  {p.direction === "in" && p.method !== "write_off" && <ReportLink payment={p.id} />}
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <T style={{ fontFamily: font.semibold }}>{formatRupees(p.amount_paise)}</T>
                  {/* "Taken back" for a payment he withdrew (4ac), from the shared paymentStatus. */}
                  <Chip tone={paymentStatus(p).tone}>{paymentStatus(p).label}</Chip>
                </View>
              </View>
            ))}
          </ListCard>
        )}
      </Body>
    </PavilionScreen>
  );
}

/** A waived or reduced fee among "Your payments" (4p, W3 item 6): no money moved, so no status, just what it was. */
function Waiver({ w, first }: { w: WaiverRow; first: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={() => router.push(`/match/${w.match_id}`)} accessibilityRole="button" testID="waiver-row"
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12,
        borderTopWidth: first ? 0 : 1, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1 }}>
        <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{w.team_name}</T>
        <T style={{ color: c.muted, fontSize: 12 }}>{`${w.kind === "waived" ? "Fee waived" : "Fee reduced"}, ${w.title}, ${shortDate(w.match_date)}`}</T>
        {w.reason ? <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>{`Reason: ${w.reason}`}</T> : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {w.saved_paise > 0 ? <T style={{ fontFamily: font.semibold, color: c.muted }}>{`${w.kind === "reduced" ? "−" : ""}${formatRupees(w.saved_paise)}`}</T> : null}
        <Chip tone="gold">{w.kind === "waived" ? "Waived" : "Reduced"}</Chip>
      </View>
    </Pressable>
  );
}
