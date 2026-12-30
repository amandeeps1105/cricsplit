import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { shortDate } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { paidForLabel, paidWhen } from "@shared/payments";
import { paymentMethodLabel, type OpenMatch } from "@shared/upi";
import { Ground, GroundHead, GroundSheet, PhotoAmount, PhotoLabel } from "@/components/ground";
import { HeaderBell } from "@/components/HeaderBell";
import { ChevronIcon, ReceiptIcon } from "@/components/icons";
import { Card, Chip, EmptyState, Loading, PavilionScreen, SectionTitle, T, TeamBadge } from "@/components/pavilion";
import { PaymentRow } from "@/components/PaymentRow";
import { loadPaymentsTab, type WaiverRow } from "@/lib/data";
import { tap } from "@/lib/haptics";
import { keys, refreshTeam } from "@/lib/query";
import { useScreenTiming } from "@/lib/speed";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** What there is to pay for in a team: "vs Infosys, 21 Dec", or "3 matches". */
function forMatches(open: OpenMatch[] | undefined) {
  if (!open?.length) return null;
  if (open.length > 1) return `${open.length} matches`;
  return `${open[0].opponent ? `vs ${open[0].opponent}` : "Match"}, ${shortDate(open[0].match_date)}`;
}

/**
 * The Payments tab (website src/app/payments/page.tsx, Under Lights): the bails photo with what's left to pay; then To pay (a row per
 * team with Pay), Teams you collect for, and Your payments (payments and waived fees, newest first).
 */
export default function PaymentsTab() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.paymentsTab, queryFn: loadPaymentsTab });
  useScreenTiming("/app/payments", !!q.data);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} title="Payments" eyebrow="Pay and get paid" />;
  const { owing, owe, managed, toConfirm, mine, teams, paidFor, waivers, openMatches, sameName } = q.data;
  const list = [...mine.map((p) => ({ at: p.paid_at, p, w: null })), ...waivers.map((w) => ({ at: w.at, p: null, w }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const team = new Map(teams.map((t) => [t.id, t]));
  const row = { minHeight: 80, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, paddingHorizontal: 18, paddingVertical: 14 };
  return (
    <PavilionScreen flush testID="payments-screen" onRefresh={() => q.refetch()} skyHeight={0}>
      <Ground photo="bails" height={92.31} room={85} top={
        <GroundHead space={[82, 173]} bell={<HeaderBell />}>
          <View style={{ paddingTop: 14 }} accessibilityRole="header" accessibilityLabel={`Payments. ${owe > 0 ? "Left to pay" : "You're all paid up"}`}>
            <PhotoLabel>{owe > 0 ? "Left to pay" : "You're all paid up"}</PhotoLabel>
            <PhotoAmount paise={owe} testID="left-to-pay" />
          </View>
        </GroundHead>
      }>
        <GroundSheet>
          {owing.length > 0 && (
            <>
              <SectionTitle first>To pay</SectionTitle>
              <Card>
                {owing.map((r, i) => (
                  <Pressable key={r.team_id} onPress={() => { tap(); router.push(`/team/${r.team_id}/pay`); }} accessibilityRole="button" testID={`pay-${r.team_id}`}
                    style={({ pressed }) => [row, { opacity: pressed ? 0.7 : 1, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }]}>
                    <TeamBadge name={r.team_name} size={46} logoUrl={team.get(r.team_id)?.logo_url} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontFamily: font.semibold }}>{r.team_name}</T>
                      {sameName.get(r.team_id) ? <T style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{sameName.get(r.team_id)!.text}</T> : null}
                      {forMatches(openMatches.get(r.team_id)) ? <T style={{ color: c.muted, fontSize: 14 }} testID="to-pay-for">{forMatches(openMatches.get(r.team_id))}</T> : null}
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", columnGap: 12, rowGap: 6 }}>
                      <T style={{ fontSize: 20, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(r.owe)}</T>
                      <View style={{ minHeight: 36, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 15 }}>Pay</Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </Card>
            </>
          )}

          {managed.length > 0 && (
            <>
              <SectionTitle first={owing.length === 0}>Teams you collect for</SectionTitle>
              <Card>
                {managed.map((t, i) => (
                  <Pressable key={t.id} onPress={() => { tap(); router.push(`/team/${t.id}/payments`); }} accessibilityRole="button" testID={`collect-${t.id}`}
                    style={({ pressed }) => [row, { opacity: pressed ? 0.7 : 1, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }]}>
                    <TeamBadge name={t.name} size={46} logoUrl={t.logo_url} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontFamily: font.semibold }}>{t.name}</T>
                      {sameName.get(t.id) ? <T style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{sameName.get(t.id)!.text}</T> : null}
                      {!toConfirm.get(t.id) ? <T style={{ color: c.muted, fontSize: 14 }}>Up to date</T> : null}
                    </View>
                    {toConfirm.get(t.id) ? (
                      <View style={{ borderRadius: 999, backgroundColor: c.ball, paddingHorizontal: 10, paddingVertical: 2 }}>
                        <Text style={{ color: "#fff", fontFamily: font.bold, fontSize: 14 }}>{toConfirm.get(t.id)} In Review</Text>
                      </View>
                    ) : null}
                    <ChevronIcon size={18} color={c.muted} />
                  </Pressable>
                ))}
              </Card>
            </>
          )}

          <SectionTitle first={owing.length + managed.length === 0}>Your payments</SectionTitle>
          {list.length === 0 ? (
            <EmptyState title="No payments yet">When you pay your team, it shows up here.</EmptyState>
          ) : (
            <Card>
              {list.map(({ p, w }, i) => w ? <Waiver key={`w-${w.match_id}`} w={w} first={i === 0} under={sameName.get(w.team_id)?.text} /> : p && p.team_id && (
                <PaymentRow key={p.id} p={p} teamId={p.team_id} first={i === 0} title={team.get(p.team_id)?.name ?? "Team"} under={sameName.get(p.team_id)?.text}
                  paidFor={paidForLabel(p, paidFor.get(p.id))} onChanged={() => refreshTeam(p.team_id!, keys.paymentsTab)}
                  line={`${p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}, ${paidWhen(p.paid_at)}`} />
              ))}
            </Card>
          )}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** A waived or reduced fee among "Your payments": no money moved, so no status, just what it was. */
function Waiver({ w, first, under }: { w: WaiverRow; first: boolean; under?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => router.push(`/match/${w.match_id}`)} accessibilityRole="button" testID="waiver-row"
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 18, paddingVertical: 16,
        borderTopWidth: first ? 0 : 1, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ marginTop: 2 }}><ReceiptIcon size={24} color={c.muted} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontFamily: font.semibold }}>{w.team_name}</T>
        {under ? <T style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{under}</T> : null}
        <T style={{ marginTop: 2, color: c.muted, fontSize: 13 }}>{`${w.kind === "waived" ? "Fee waived" : "Fee reduced"}, ${w.title}, ${shortDate(w.match_date)}`}</T>
        {w.reason ? <T style={{ marginTop: 2, color: c.muted, fontSize: 13 }}>{`Reason: ${w.reason}`}</T> : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {w.saved_paise > 0 ? <T style={{ fontSize: 17, fontFamily: font.semibold, color: c.muted }}>{`${w.kind === "reduced" ? "−" : ""}${formatRupees(w.saved_paise)}`}</T> : null}
        <Chip tone="gold">{w.kind === "waived" ? "Waived" : "Reduced"}</Chip>
      </View>
    </Pressable>
  );
}
