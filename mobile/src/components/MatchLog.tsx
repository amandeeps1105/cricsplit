import { useState } from "react";
import { View } from "react-native";
import type { MatchLogLine } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { ChevronIcon } from "./icons";
import { Card, T } from "./pavilion";
import { Press } from "./Press";

const WHEN = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * Match log (4p, W4 item 3; website src/app/matches/[id]/MatchLog.tsx): who did what in this match, newest first,
 * from public.match_log. Only the captain, treasurer and admin get it. Closed until tapped, 10 lines, then 20 more.
 */
export function MatchLog({ lines }: { lines: MatchLogLine[] }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(10);
  const dot = { green: c.pitch, gold: c.goldInk, red: c.owe, neutral: c.faint };
  return (
    <Card style={{ marginTop: 16, padding: 0, overflow: "hidden" }} testID="match-log">
      <Press onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID="match-log-open"
        style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: font.bold }}>Match log</T>
          <T style={{ color: c.muted, fontSize: 13 }}>{`${lines.length} ${lines.length === 1 ? "entry" : "entries"} | only captain, treasurer and admin`}</T>
        </View>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><ChevronIcon size={18} color={c.muted} /></View>
      </Press>
      {open && (
        <>
          {lines.slice(0, shown).map((l, i) => (
            <View key={`${l.at}-${i}`} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line }}>
              <View style={{ marginTop: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: dot[l.tone] ?? dot.neutral }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T style={{ fontSize: 14 }}><T style={{ fontFamily: font.semibold, fontSize: 14 }}>{l.who}</T> {l.what}</T>
                <T style={{ color: c.muted, fontSize: 12 }}>{WHEN.format(new Date(l.at))}</T>
              </View>
            </View>
          ))}
          {lines.length > shown && (
            <Press onPress={() => setShown((n) => n + 20)} accessibilityRole="button" testID="match-log-more"
              style={{ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 12, alignItems: "center" }}>
              <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Show more</T>
            </Press>
          )}
        </>
      )}
    </Card>
  );
}
