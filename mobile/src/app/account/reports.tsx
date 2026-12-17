import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { shortDateTime } from "@shared/format";
import { REPORT_SENT, REPORT_STATUS, reasonLabel, type ReportStatus, type ReportTarget } from "@shared/reports";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, Card, Chip, HeroHeader, ConfirmButton, EmptyState, Hint, ListCard, Loading, Note, PavilionScreen, T } from "@/components/pavilion";
import { withdrawReport } from "@/lib/actions";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

export interface MyReport {
  id: string; kind: "report" | "dispute"; target_kind: ReportTarget; reason: string; note: string | null;
  status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null;
}

async function loadMyReports(): Promise<MyReport[]> {
  const { data, error } = await supabase.rpc("my_reports");
  if (error) throw error;
  return (data ?? []) as MyReport[];
}

/** The reports and disputes you sent, and what came of them (src/app/profile/reports/page.tsx; security round 3b). */
export default function MyReports() {
  const c = useColors();
  const { sent } = useLocalSearchParams<{ sent?: string }>();
  const q = useQuery({ queryKey: ["my-reports"], queryFn: loadMyReports });
  const [takenBack, setTakenBack] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const reports = q.data;

  return (
    <PavilionScreen tabBar="profile" testID="reports-screen" onRefresh={() => q.refetch()}>
      <HeroHeader back bell={<HeaderBell />} eyebrow="Your account" title="Your reports" />
      <Body style={{ gap: 12, marginTop: -80 }}>
        {sent && !takenBack && <Note tone="green" role="status">{REPORT_SENT}</Note>}
        {takenBack && <Note tone="green" role="status">Taken back.</Note>}
        {reports.length === 0 ? (
          <Card><EmptyState title="Nothing reported">To report a problem, open the payment, match or player and tap Report a problem.</EmptyState></Card>
        ) : (
          <ListCard label="Your reports">
            {reports.map((r, i) => {
              const s = REPORT_STATUS[r.status];
              return (
                <View key={r.id} testID={`report-${r.id}`} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <T style={{ fontFamily: font.semibold, flexShrink: 1 }}>{`${r.kind === "dispute" ? "Dispute" : "Report"}: ${reasonLabel(r.target_kind, r.reason)}`}</T>
                    <Chip tone={s.tone}>{s.label}</Chip>
                  </View>
                  <T style={{ color: c.muted, fontSize: 14 }}>{`${r.label ?? "Removed"}. Sent ${shortDateTime(r.created_at)}.`}</T>
                  {r.note ? <T style={{ fontSize: 14 }}>{`“${r.note}”`}</T> : null}
                  {r.resolution ? <T style={{ fontSize: 14 }}><T style={{ fontFamily: font.semibold, fontSize: 14 }}>CricSplit:</T> {r.resolution}</T> : null}
                  {(r.status === "open" || r.status === "looking") && (
                    <View style={{ flexDirection: "row", paddingTop: 4 }}>
                      <ConfirmButton title="Take it back" confirmLabel="Take it back" question="Sure?" testID="withdraw-report"
                        run={async () => {
                          const res = await withdrawReport(r.id);
                          if (res.ok) {
                            setTakenBack(true);
                            await q.refetch();
                          }
                          return res;
                        }} />
                    </View>
                  )}
                </View>
              );
            })}
          </ListCard>
        )}
        <Hint>
          A money problem (a dispute) never changes any amount by itself. If something needs fixing, the captain fixes it with an adjustment.
        </Hint>
      </Body>
    </PavilionScreen>
  );
}
