import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { shortDay } from "@shared/format";
import { reasonLabel, reportAbout, reportMatchRows, reportOutcome, type ReportMatches, type ReportStatus, type ReportTarget } from "@shared/reports";
import { ChevronIcon } from "@/components/icons";
import { T } from "@/components/pavilion";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

function Step({ who, did, waiting = false, last = false, children }: { who: string; did: string; waiting?: boolean; last?: boolean; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ paddingLeft: 32, paddingBottom: last ? 0 : 16 }}>
      <View style={{ position: "absolute", left: 3, top: 3, width: 14, height: 14, borderRadius: 7,
        ...(waiting ? { borderWidth: 2.5, borderColor: c.bail } : { backgroundColor: c.ink }) }} />
      {!last && <View style={{ position: "absolute", left: 9, top: 23, bottom: 0, width: 2, backgroundColor: c.line }} />}
      <T style={{ color: c.muted, fontSize: 15 }}><T style={{ fontFamily: font.semibold, fontSize: 15 }}>{who}</T> {did}</T>
      {children}
    </View>
  );
}

/** A report step by step: what was reported, then CricSplit's answer (website `ReportSteps`, owner 27 Dec 2026). */
export function ReportSteps({ who, dispute, report: r, more, own = false }: {
  who: string; dispute: boolean; more?: ReportMatches; own?: boolean;
  report: { target_kind: ReportTarget; reason: string; note: string | null; status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null };
}) {
  const c = useColors();
  const out = reportOutcome(r, dispute);
  const about = reportAbout(r.target_kind, r.label, more);
  const { rows, others } = reportMatchRows(more, own);
  const big = { fontFamily: font.semibold, fontSize: 17, marginTop: 2 } as const;
  return (
    <View accessibilityRole="list">
      <Step who={who} did={`reported, ${shortDay(r.created_at)}`}>
        <T style={big}>“{reasonLabel(r.target_kind, r.reason)}”</T>
        {r.note ? <T style={{ fontSize: 15, marginTop: 2 }}>“{r.note}”</T> : null}
        {about ? <T style={{ fontSize: 15, marginTop: 2 }}>{about}</T> : null}
        {rows.map((m) => (
          <Pressable key={m.id} onPress={() => router.push(`/match/${m.id}`)} accessibilityRole="link" testID={`report-match-${m.id}`}
            style={({ pressed }) => ({ marginTop: 8, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10,
              borderRadius: 14, backgroundColor: pressed ? c.hover : c.wash, paddingHorizontal: 14, paddingVertical: 10 })}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{m.title}</T>
              <T style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{m.line}</T>
            </View>
            <ChevronIcon size={16} color={c.muted} />
          </Pressable>
        ))}
        {others > 0 ? <T style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>and {others} more</T> : null}
      </Step>
      <Step who="CricSplit" did={`${out.did}${!out.waiting && r.closed_at ? `, ${shortDay(r.closed_at)}` : ""}`} waiting={out.waiting} last>
        <T style={big}>{out.says}</T>
        {out.hint ? <T style={{ fontSize: 15, marginTop: 2 }}>{out.hint}</T> : null}
      </Step>
    </View>
  );
}
