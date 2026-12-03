import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { REPORT_INTRO, REPORT_LIMITS, REPORT_REASONS, type ReportTarget } from "@shared/reports";
import { HINTS } from "@shared/text-rules";
import { Body, Button, Card, ErrorText, HeroHeader, Hint, PavilionScreen, T } from "@/components/pavilion";
import { raiseReport } from "@/lib/actions";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const UUID = /^[0-9a-f-]{36}$/i;

/** What's being reported, in words ("₹500 payment, Sky Hawks, 4 Nov"), or null if this player can't report it. */
async function loadTarget(target: ReportTarget, id: string): Promise<{ label: string; team_name: string } | null> {
  const { data, error } = await supabase.rpc("report_target", { p_target_kind: target, p_target: id });
  if (error) return null;
  return ((data ?? []) as { label: string; team_name: string }[])[0] ?? null;
}

/**
 * "Report a problem" with a payment, a match or a teammate (src/app/report/page.tsx; security round 3b). One form: a
 * reason and a note. Money reasons go to CricSplit as a dispute (the captain and treasurer can see it); the rest are
 * reports only CricSplit sees.
 */
export default function Report() {
  const c = useColors();
  const params = useLocalSearchParams<{ payment?: string; match?: string; player?: string }>();
  const target: ReportTarget | null = params.payment ? "payment" : params.match ? "match" : params.player ? "player" : null;
  const id = params.payment ?? params.match ?? params.player ?? "";
  const valid = !!target && UUID.test(id);
  const q = useQuery({ queryKey: ["report-target", target, id], queryFn: () => loadTarget(target!, id), enabled: valid, gcTime: 0 });
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!target) return;
    if (reason === "other" && !note.trim()) return setError("Say what the problem is.");
    setBusy(true);
    setError(null);
    const r = await raiseReport({ target, id, reason, note });
    setBusy(false);
    if (r.error) return setError(r.error);
    router.replace("/account/reports?sent=1");
  }

  return (
    <PavilionScreen tabBar={false} testID="report-screen">
      <HeroHeader back eyebrow={q.data?.team_name ?? "CricSplit"} title="Report a problem" tall={false} />
      <Body>
        <Card style={{ padding: 16, gap: 16 }}>
          {!valid || q.data === null ? (
            <ErrorText>You can't report this.</ErrorText>
          ) : !q.data ? (
            <Hint>Loading…</Hint>
          ) : (
            <>
              <View style={{ gap: 4 }}>
                <T style={{ fontFamily: font.semibold }} testID="report-about">{q.data.label}</T>
                <Hint>{REPORT_INTRO[target!]}</Hint>
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel="What's wrong?" style={{ gap: 8 }}>
                <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>What's wrong?</T>
                {REPORT_REASONS[target!].map((r) => {
                  const on = reason === r.value;
                  return (
                    <Pressable key={r.value} onPress={() => { setReason(r.value); setError(null); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
                      testID={`reason-${r.value}`}
                      style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, borderColor: on ? c.pitch : c.line,
                        backgroundColor: on ? c.turf : c.card, paddingHorizontal: 14, paddingVertical: 12 }}>
                      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: on ? c.pitch : c.line, alignItems: "center", justifyContent: "center" }}>
                        {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.pitch }} /> : null}
                      </View>
                      <T style={{ flex: 1, fontSize: 15 }}>{r.label}</T>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ gap: 6 }}>
                <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>
                  {reason === "other" ? "Say what the problem is" : "A few words (optional)"}
                </T>
                <TextInput value={note} onChangeText={setNote} maxLength={REPORT_LIMITS.note} multiline numberOfLines={3} textAlignVertical="top"
                  accessibilityLabel={reason === "other" ? "Say what the problem is" : "A few words (optional)"} testID="report-note"
                  style={{ minHeight: 88, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12,
                    fontSize: 15, fontFamily: font.medium, color: c.ink }} />
                <Hint>{HINTS.text}</Hint>
              </View>
              <ErrorText>{error}</ErrorText>
              <Button title="Send to CricSplit" busyTitle="Sending…" busy={busy} disabled={!reason} onPress={() => void send()} testID="report-send" />
              <T style={{ color: c.muted, fontSize: 12 }}>{`Up to ${REPORT_LIMITS.perDay} reports a day. False reports can lead to a warning.`}</T>
            </>
          )}
        </Card>
      </Body>
    </PavilionScreen>
  );
}
