import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { REPORT_SENT, type ReportMatches, type ReportStatus, type ReportTarget } from "@shared/reports";
import { GroundHead, PhotoLabel, PhotoTitle } from "@/components/ground";
import { HeaderBell } from "@/components/HeaderBell";
import { Card, ConfirmButton, EmptyState, Hint, Loading, Note, PavilionScreen } from "@/components/pavilion";
import { ReportSteps } from "@/components/ReportSteps";
import { withdrawReport } from "@/lib/actions";
import { supabase } from "@/lib/supabase";

export interface MyReport {
  id: string; kind: "report" | "dispute"; target_kind: ReportTarget; reason: string; note: string | null;
  status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null;
}

const waiting = (r: MyReport) => r.status === "open" || r.status === "looking";

async function loadMyReports() {
  const [{ data, error }, { data: m }] = await Promise.all([supabase.rpc("my_reports"), supabase.rpc("report_matches")]);
  if (error) throw error;
  // Still being checked first, then the decided ones; newest first in each.
  const reports = ((data ?? []) as MyReport[]).sort((a, b) => Number(waiting(b)) - Number(waiting(a)));
  return { reports, matches: new Map(((m ?? []) as ReportMatches[]).map((x) => [x.report_id, x])) };
}

/** The reports and disputes you sent, step by step (website src/app/profile/reports/page.tsx, 27 Dec 2026). */
export default function MyReports() {
  const { sent } = useLocalSearchParams<{ sent?: string }>();
  const q = useQuery({ queryKey: ["my-reports"], queryFn: loadMyReports });
  const [takenBack, setTakenBack] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const { reports, matches } = q.data;

  return (
    <PavilionScreen tabBar="profile" testID="reports-screen" onRefresh={() => q.refetch()} skyHeight={0}>
      <GroundHead back backTo="/profile" bell={<HeaderBell />} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}><PhotoLabel>Your account</PhotoLabel><PhotoTitle>Your Reports</PhotoTitle></View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 140, gap: 12 }}>
        {sent && !takenBack && <Note tone="green" role="status">{REPORT_SENT}</Note>}
        {takenBack && <Note tone="green" role="status">Taken back.</Note>}
        {reports.length === 0 ? (
          <Card><EmptyState title="Nothing reported">To report a problem, open the payment, match or player and tap Report a problem.</EmptyState></Card>
        ) : (
          <>
            <Hint>Problems you reported to CricSplit</Hint>
            <View style={{ gap: 12 }} accessibilityLabel="Your reports">
              {reports.map((r) => (
                <Card key={r.id} testID={`report-${r.id}`} style={{ padding: 18 }}>
                  <ReportSteps who="You" dispute={r.kind === "dispute"} report={r} more={matches.get(r.id)} own />
                  {waiting(r) && (
                    <View style={{ flexDirection: "row", paddingLeft: 32, paddingTop: 12 }}>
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
                </Card>
              ))}
            </View>
          </>
        )}
        <Hint style={{ textAlign: "center", alignSelf: "center", maxWidth: 360, marginTop: 4 }}>
          A money problem (a dispute) never changes any amount by itself. If something needs fixing, the captain fixes it with an adjustment.
        </Hint>
      </View>
    </PavilionScreen>
  );
}
