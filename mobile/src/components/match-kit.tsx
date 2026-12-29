import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { longDate, shortDate } from "@shared/format";
import { shortNames } from "@shared/short-names";
import { clockTime } from "@shared/availability";
import { HINTS, LIMITS } from "@shared/text-rules";
import { tick } from "@/lib/haptics";
import { dateParts, Ticket, TicketStub } from "./ground";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CalendarIcon, CheckIcon, ClockIcon } from "./icons";
import { Avatar, Button, Card, Field, Hint, T } from "./pavilion";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };

/** A date as "Sat 28 Nov 2026", opening the phone's own calendar. Value is YYYY-MM-DD. */
export function DateField({ label, value, onChange, testID, short }: { label: string; value: string; onChange: (v: string) => void; testID?: string;
  /** Beside another box: "29 Dec 2026" instead of the long date. */
  short?: boolean;
}) {
  const c = useColors();
  const [iosOpen, setIosOpen] = useState(false);
  if (Platform.OS === "web") {
    return <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" testID={testID} />;
  }
  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: fromIso(value), mode: "date", onChange: (e, d) => { if (e.type === "set" && d) onChange(iso(d)); } });
    } else setIosOpen((v) => !v);
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{label}</Text>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${longDate(value)}. Change`} testID={testID}
        style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, borderRadius: 18, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>{short ? shortDate(value) + " " + value.slice(0, 4) : longDate(value)}</T>
        <CalendarIcon size={19} color={c.muted} />
      </Pressable>
      {iosOpen && Platform.OS === "ios" && (
        <DateTimePicker value={fromIso(value)} mode="date" display="inline" onChange={(_, d) => { if (d) onChange(iso(d)); }} />
      )}
    </View>
  );
}

/** A time of day as "7:30 am", opening the phone's own clock. Value is "HH:MM" (Indian time). */
export function TimeField({ label, value, onChange, testID }: { label: string; value: string; onChange: (v: string) => void; testID?: string }) {
  const c = useColors();
  const [iosOpen, setIosOpen] = useState(false);
  if (Platform.OS === "web") return <Field label={label} value={value} onChangeText={onChange} placeholder="HH:MM" testID={testID} />;
  const [h, m] = (value || "07:00").split(":").map(Number);
  const asDate = new Date(2000, 0, 1, h || 0, m || 0);
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: asDate, mode: "time", is24Hour: false, onChange: (e, d) => { if (e.type === "set" && d) onChange(hhmm(d)); } });
    } else setIosOpen((v) => !v);
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{label}</Text>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${clockTime(value || "07:00")}. Change`} testID={testID}
        style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, borderRadius: 18, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>{clockTime(value || "07:00")}</T>
        <ClockIcon size={19} color={c.muted} />
      </Pressable>
      {iosOpen && Platform.OS === "ios" && (
        <DateTimePicker value={asDate} mode="time" display="spinner" onChange={(_, d) => { if (d) onChange(hhmm(d)); }} />
      )}
    </View>
  );
}

export interface Face { id: string; name: string; avatar?: string | null }

/**
 * Players as round faces, four in a row: tap to tick (website `Faces`). Two players with the same first name show as "Rahul S.";
 * screen readers hear the full name. `one`: only one can be picked. `under`: a small line under the name (his share).
 */
export function Faces({ players, picked, onToggle, one, under, label, testPrefix = "pick" }: {
  players: Face[]; picked: Set<string>; onToggle: (id: string) => void; one?: boolean;
  under?: (id: string) => React.ReactNode; label?: (name: string) => string; testPrefix?: string;
}) {
  const c = useColors();
  const short = shortNames(players);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }} accessibilityRole={one ? "radiogroup" : undefined}>
      {players.map((p) => {
        const on = picked.has(p.id);
        const small = under?.(p.id);
        return (
          <Pressable key={p.id} onPress={() => { tick(); onToggle(p.id); }} accessibilityRole={one ? "radio" : "checkbox"} accessibilityState={{ checked: on }}
            accessibilityLabel={label?.(p.name) ?? p.name} testID={`${testPrefix}-${p.id}`}
            style={{ width: "25%", alignItems: "center", paddingHorizontal: 3 }}>
            {({ pressed }) => (
              <>
                <View style={{ marginBottom: 5, transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                  {on || p.avatar ? (
                    <View style={{ opacity: on ? 1 : 0.4 }}><Avatar name={p.name} src={p.avatar} size={56} /></View>
                  ) : (
                    <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 19 }}>{initials(p.name)}</Text>
                    </View>
                  )}
                  {on ? (
                    <View style={{ position: "absolute", right: -4, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
                      <CheckIcon size={13} strokeWidth={3.4} color={c.ctaInk} />
                    </View>
                  ) : null}
                </View>
                <T numberOfLines={2} style={{ textAlign: "center", fontSize: 14, lineHeight: 18, fontFamily: on ? font.semibold : font.medium, color: on ? c.ink : c.muted }}>{short.get(p.id)}</T>
                {small ? <T style={{ fontSize: 13, fontFamily: font.medium, color: c.muted, fontVariant: ["tabular-nums"] }}>{small}</T> : null}
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** "Who Played?": tap the faces (website `PlayerPicker`). */
export function PlayerPicker({ players, picked, onChange, last }: {
  players: Face[];
  picked: Set<string>;
  onChange: (next: Set<string>) => void;
  /** The team's latest match, to tick the same players in one tap. */
  last?: { ids: string[]; label: string };
}) {
  const c = useColors();
  const all = picked.size === players.length;
  const sameAsLast = !!last && picked.size === last.ids.length && last.ids.every((id) => picked.has(id));
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
    <View testID="player-picker">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12, paddingHorizontal: 6 }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4 }}>
          Who Played? <Text style={{ color: c.muted, fontFamily: font.regular }} testID="who-played-count">{picked.size}</Text>
        </Text>
        <Pressable onPress={() => onChange(all ? new Set() : new Set(players.map((p) => p.id)))} accessibilityRole="button" hitSlop={8} testID="select-all"
          style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{all ? "Clear all" : "Select all"}</Text>
        </Pressable>
      </View>
      {last && (
        <Pressable onPress={() => onChange(new Set(last.ids))} accessibilityRole="button" accessibilityState={{ selected: sameAsLast }} testID="same-as-last"
          style={{ marginBottom: 20 }}>
          <Card style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 18, paddingVertical: 10 }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: font.semibold }}>Same as Last Match</T>
              <T style={{ color: c.muted, fontSize: 14 }}>{last.ids.length} players, {last.label}</T>
            </View>
            {sameAsLast
              ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}><CheckIcon size={14} strokeWidth={3} color={c.ctaInk} /></View>
              : <T style={{ fontSize: 15, fontFamily: font.semibold }}>Use</T>}
          </Card>
        </Pressable>
      )}
      <Faces players={players} picked={picked} onToggle={toggle} />
    </View>
  );
}

/**
 * A match's details (New Match, Edit Match), with the match ticket filling in as they're typed (website `MatchFields`):
 * Opponent; Date and Ground side by side.
 */
export function MatchFields({ teamName, opponent, setOpponent, date, setDate, venue, setVenue, played }: {
  teamName: string; opponent: string; setOpponent: (v: string) => void; date: string; setDate: (v: string) => void;
  venue: string; setVenue: (v: string) => void; played: number;
}) {
  const c = useColors();
  const on = /^\d{4}-\d{2}-\d{2}$/.test(date) ? dateParts(date) : null;
  return (
    <View style={{ gap: 16 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="match-ticket">
        <Ticket title={<>{teamName} <Text style={{ fontSize: 16, color: c.muted }}>vs</Text> <Text style={opponent.trim() ? undefined : { color: c.muted }}>{opponent.trim() || "Opponent"}</Text></>}
          stub={<TicketStub top={on?.top} main={on?.main ?? "–"} bottom={on?.bottom} />}>
          <T style={{ color: c.ink, opacity: 0.82, fontSize: 14 }}>{venue.trim() || "Ground"}, {played} played</T>
        </Ticket>
      </View>
      <View style={{ gap: 6 }}>
        <Field label="Opponent" value={opponent} onChangeText={setOpponent} placeholder="Home XI" maxLength={LIMITS.opponent} testID="opponent" />
        <Hint>{HINTS.teamName}</Hint>
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}><DateField label="Date" value={date} onChange={setDate} testID="match-date" short /></View>
          <View style={{ flex: 1, minWidth: 0 }}><Field label="Ground" value={venue} onChangeText={setVenue} placeholder="Sector 21" maxLength={LIMITS.ground} testID="venue" /></View>
        </View>
        <Hint>Ground: {HINTS.ground}</Hint>
      </View>
    </View>
  );
}

/** Shown instead of the new-match form while the admin has matches switched off (PausedNotice.tsx). */
export function MatchesPaused({ onBack }: { onBack: () => void }) {
  return (
    <Card style={{ padding: 20, alignItems: "center", gap: 8 }}>
      <T style={{ fontFamily: font.semibold, fontSize: 18, textAlign: "center" }}>New matches are paused for now</T>
      <Hint style={{ textAlign: "center" }}>CricSplit is being tested with one team before it opens to everyone. Adding matches opens soon.</Hint>
      <View style={{ alignSelf: "stretch", marginTop: 8 }}><Button variant="ghost" title="Back" onPress={onBack} /></View>
    </Card>
  );
}
