import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import type { CostExplain, SplitTable } from "@shared/split-explain";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { ChevronIcon } from "./icons";
import { Card, T } from "./pavilion";
import { Press } from "./Press";

/**
 * "How the split works" (4r, website src/app/matches/[id]/page.tsx): a finalized match's cost opens to show who paid
 * it, the sum behind it and each player's amount with any note. Same words as the website (shared/split-explain.ts).
 */
export function ExplainedCost({ row, x, first, testID }: { row: React.ReactNode; x: CostExplain; first: boolean; testID?: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityHint="Shows how this cost was split" testID={testID} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, flexDirection: "row", alignItems: "center" })}>
        <View style={{ flex: 1 }}>{row}</View>
        <View style={{ paddingLeft: 8, transform: [{ rotate: open ? "270deg" : "90deg" }] }}><ChevronIcon size={16} color={c.muted} /></View>
      </Pressable>
      {open && (
        <View style={{ paddingBottom: 16, gap: 8 }} testID={testID ? `${testID}-how` : undefined}>
          <T style={{ fontSize: 15, color: c.muted }}>{x.paidText}</T>
          {x.sentences.map((t) => <T key={t} style={{ fontSize: 15, color: c.muted }}>{t}</T>)}
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line }}>
            {x.people.map((p, i) => (
              <View key={p.player_id} style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12,
                paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={{ fontFamily: font.medium, fontSize: 14 }}>{p.name}{p.you ? <T style={{ color: c.muted }}> (You)</T> : null}</T>
                  {p.note ? <T style={{ color: c.goldInk, fontSize: 12 }}>{p.note}</T> : null}
                </View>
                <T style={{ fontFamily: font.bold, fontSize: 14 }}>{formatRupees(p.amount)}</T>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const ROW_H = 46;
const NAME_W = 128;
const CELL_W = 92;

/**
 * "Understand the Split Better" (4u): the whole match as a table, closed until tapped. Names stay on the left while the
 * costs scroll sideways; your row is highlighted; Total row and the same footnote as the website.
 */
export function SplitTableCard({ table, collectorFirst, page }: {
  table: SplitTable;
  /** On its own screen (Every Player's Split): always open, no heading row. */
  page?: boolean;
  /** The collector's first name when the team owes the reader and he isn't the collector; null otherwise. */
  collectorFirst: string | null;
}) {
  const c = useColors();
  const [opened, setOpen] = useState(false);
  const open = page || opened;
  const mine = table.rows.find((r) => r.you);
  const heads = [...table.columns.map((k) => k.label), "Share", "Paid upfront", "Owes / owed"];
  const cell = (text: React.ReactNode, key: string, opts: { bold?: boolean; color?: string; mark?: string | null } = {}) => (
    <View key={key} style={{ width: CELL_W, height: ROW_H, paddingHorizontal: 8, alignItems: "flex-end", justifyContent: "center" }}>
      <T numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 13, fontFamily: opts.bold ? font.semibold : font.regular, color: opts.color ?? c.ink }}>{text}</T>
      {opts.mark ? <T maxFontSizeMultiplier={1.2} style={{ fontSize: 11, color: c.goldInk }}>{opts.mark}</T> : null}
    </View>
  );
  const dash = <T style={{ color: c.muted }}>–</T>;
  const rowBg = (you: boolean) => (you ? c.turf : c.card);

  return (
    <Card style={{ marginTop: page ? 0 : 12, padding: 0, overflow: "hidden" }} testID="split-table">
      {page ? null : <Press onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID="split-table-open"
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14 }}>
        <T style={{ fontFamily: font.semibold }}>Understand the Split Better</T>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><ChevronIcon size={18} color={c.muted} /></View>
      </Press>}
      {open && (
        <>
          {table.columns.length > 1 && (
            <T style={{ borderTopWidth: page ? 0 : 1, borderTopColor: c.line, paddingHorizontal: 16, paddingVertical: 8, fontSize: 12, color: c.muted }} testID="split-swipe">
              Swipe sideways to see every cost and the totals →
            </T>
          )}
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.line }}>
            {/* Names, fixed on the left. */}
            <View style={{ width: NAME_W, borderRightWidth: 1, borderRightColor: c.line }}>
              <View style={{ height: ROW_H, justifyContent: "center", paddingHorizontal: 12, backgroundColor: c.wash }}>
                <T style={{ fontSize: 12, fontFamily: font.semibold, color: c.muted }}>Player</T>
              </View>
              {table.rows.map((r) => (
                <View key={r.player_id} style={{ height: ROW_H, justifyContent: "center", paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: rowBg(r.you) }}>
                  <T numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ fontSize: 13, fontFamily: font.medium }}>{r.name}{r.you ? <T style={{ color: c.muted }}> (You)</T> : null}</T>
                </View>
              ))}
              <View style={{ height: ROW_H, justifyContent: "center", paddingHorizontal: 12, borderTopWidth: 2, borderTopColor: c.line }}>
                <T style={{ fontSize: 13, fontFamily: font.semibold }}>Total</T>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator testID="split-table-scroll">
              <View>
                <View style={{ flexDirection: "row", backgroundColor: c.wash }}>
                  {heads.map((h, i) => (
                    <View key={`${h}-${i}`} style={{ width: CELL_W, height: ROW_H, paddingHorizontal: 8, alignItems: "flex-end", justifyContent: "center" }}>
                      <T numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ fontSize: 12, fontFamily: font.semibold, color: h === "Share" ? c.ink : c.muted, textAlign: "right" }}>{h}</T>
                    </View>
                  ))}
                </View>
                {table.rows.map((r) => (
                  <View key={r.player_id} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.line, backgroundColor: rowBg(r.you) }} testID={`split-row-${r.player_id}`}>
                    {r.cells.map((k, i) => cell(k.amount === null ? dash : formatRupees(k.amount), table.columns[i].id, { mark: k.mark }))}
                    {cell(formatRupees(r.share), "share", { bold: true })}
                    {cell(r.upfront ? formatRupees(r.upfront) : dash, "upfront")}
                    {cell(r.net > 0 ? `owes ${formatRupees(r.net)}` : r.net < 0 ? `owed ${formatRupees(-r.net)}` : dash, "net", { color: r.net < 0 ? c.pitch : undefined })}
                  </View>
                ))}
                <View style={{ flexDirection: "row", borderTopWidth: 2, borderTopColor: c.line }}>
                  {table.totals.cells.map((t, i) => cell(formatRupees(t), table.columns[i].id, { bold: true }))}
                  {cell(formatRupees(table.totals.share), "share", { bold: true })}
                  {cell(formatRupees(table.totals.upfront), "upfront", { bold: true })}
                  {cell("", "net")}
                </View>
              </View>
            </ScrollView>
          </View>
          <T style={{ borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingVertical: 12, fontSize: 12, color: c.muted }}>
            Share − paid upfront = what each player owes, or is owed back. This is for this match&apos;s costs only; payments are on the Payments page.
          </T>
          {/* Only for the reader when the team owes him and he isn't the one collecting. */}
          {mine && mine.net < 0 && collectorFirst && (
            <T style={{ borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, fontFamily: font.semibold, color: c.pitch }}
              testID="split-table-payback">
              {`${collectorFirst} will collect what you're owed (${formatRupees(-mine.net)}) from the others, then pay you by UPI or cash.`}
            </T>
          )}
        </>
      )}
    </Card>
  );
}
