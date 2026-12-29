import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { ago, SPEED_SCREENS, type AdminAttention } from "@shared/admin";
import { formatRupees } from "@shared/money/split";
import { AlertIcon, ClockIcon, DocIcon, PeopleIcon, TrashIcon } from "@/components/icons";
import { Card, Chip, EmptyState, Field, HeroAmount, Hint, LabelMono, ListCard, ObsCard, ObsChip, ObsRule, SectionTitle, SmallButton, SwitchRow, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import type { AppVersionRow, loadAdminOverview } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { StatCard } from "./kit";

type Data = Awaited<ReturnType<typeof loadAdminOverview>>;
export type Go = (s: string, extra?: Record<string, string | undefined>) => void;

const KIND: Partial<Record<string, { chip: string; tone: "gold" | "red" | "neutral"; action: string }>> = {
  review: { chip: "In Review", tone: "gold", action: "Open payments" },
  captain: { chip: "Captain", tone: "red", action: "Fix team" },
  draft: { chip: "Old draft", tone: "neutral", action: "Open match" },
  deletion: { chip: "Deletion", tone: "neutral", action: "Open player" },
  question: { chip: "Questioned", tone: "red", action: "Open match" },
  report: { chip: "Report", tone: "red", action: "Open on website" },
  team_request: { chip: "Team request", tone: "gold", action: "Open on website" },
};
/** A kind this app doesn't know yet (added on the website later): shown plainly, never a crash (APP-ROUND 19). */
const OTHER = { chip: "To check", tone: "neutral" as const, action: "Open on website" };

/** The admin Overview (src/app/admin/page.tsx). */
export function Overview({ data, go, refresh }: { data: Data; go: Go; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const { o, attention, access, speed, weeks, versions } = data;
  const [now] = useState(() => Date.now());
  if (!o) return <EmptyState title="Couldn't load the numbers">Pull down to try again.</EmptyState>;
  const collectedShare = o.costs_paise > 0 ? Math.min(100, Math.round((o.collected_paise / o.costs_paise) * 100)) : 0;

  function open(a: AdminAttention) {
    if (a.kind === "review") router.push(`/team/${a.team_id}/payments`);
    else if (a.kind === "captain") go("teams", { team: a.ref_id });
    else if (a.kind === "deletion") go("players", { filter: "deletion_pending", q: a.ref_id });
    // Reports and disputes (3b) are handled on the website for now: Admin, Reports.
    else if (a.kind === "report") Alert.alert("Reports", "Open Admin, Reports on the website to look at it.");
    else if (a.kind === "draft" || a.kind === "question") router.push(`/match/${a.ref_id}`);
    // Team requests are answered on the website (WhatsApp and email go out from there).
    else Alert.alert(KIND[a.kind]?.chip ?? "To check", "Open Admin on the website to answer it.");
  }

  return (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>
        <StatCard label="Players verified" value={String(o.players_registered)} sub={`${o.players_not_registered} not verified yet`}
          onPress={() => go("players", { filter: "registered" })} />
        <StatCard label="Active this week" value={`${o.active_players_7d} of ${o.players_registered}`}
          sub={`verified players seen in 7 days, ${o.new_players_7d} new`} onPress={() => go("players", { filter: "registered" })} />
        <StatCard label="Teams" value={String(o.teams_active)} sub={o.teams_closed ? `${o.teams_closed} closed` : "None closed"} onPress={() => go("teams")} />
        <StatCard label="Matches completed" value={String(o.matches_finalized)} onPress={() => go("matches", { status: "finalized" })}
          sub={`${o.matches_draft} draft${o.matches_draft === 1 ? "" : "s"}, ${o.matches_7d} this week`} />
      </View>

      <ObsCard overlap={false} style={{ marginTop: 12 }} testID="admin-money">
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <View>
            <LabelMono>Money</LabelMono>
            <View style={{ marginTop: 8 }}><HeroAmount paise={o.collected_paise} decimals={false} size={38} /></View>
            <T style={{ marginTop: 4, color: c.muted, fontSize: 13 }}>collected across every team</T>
          </View>
          <View style={{ marginTop: 4 }}><ObsChip>{`${collectedShare}% collected`}</ObsChip></View>
        </View>
        <WeeklyChart rows={weeks} />
        <ObsRule />
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
          <Money label="Match costs" value={formatRupees(o.costs_paise)} />
          <Money label="Collected" value={formatRupees(o.collected_paise)} />
          <Money label="Still owed" value={formatRupees(o.outstanding_paise)} tone={o.outstanding_paise > 0 ? "owe" : undefined} />
          <Money label="In Review" value={formatRupees(o.in_review_paise)} sub={`${o.in_review} payment${o.in_review === 1 ? "" : "s"}`}
            tone={o.in_review > 0 ? "gold" : undefined} />
        </View>
      </ObsCard>

      <SectionTitle right={attention.length > 0 ? <Chip tone="gold">{attention.length}</Chip> : undefined}>Needs attention</SectionTitle>
      {attention.length === 0 ? (
        <EmptyState title="All clear">Old payments In Review, old drafts, captains who can&apos;t log in and pending deletions show up here.</EmptyState>
      ) : (
        <ListCard label="Needs attention">
          {attention.map((a, i) => {
            const k = KIND[a.kind] ?? OTHER;
            const Icon = a.kind === "review" ? ClockIcon : a.kind === "captain" ? PeopleIcon : a.kind === "draft" ? DocIcon : a.kind === "deletion" ? TrashIcon : AlertIcon;
            return (
              <Pressable key={`${a.kind}-${a.ref_id}`} onPress={() => open(a)} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14,
                  borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.wash : undefined })}>
                <View style={{ width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center",
                  backgroundColor: k.tone === "red" ? c.ballSoft : k.tone === "gold" ? c.goldSoft : c.wash }}>
                  <Icon size={19} color={k.tone === "red" ? c.owe : k.tone === "gold" ? c.goldInk : c.ink} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Chip tone={k.tone}>{k.chip}</Chip>
                    <T style={{ color: c.muted, fontSize: 12 }}>{ago(a.since, now)}</T>
                  </View>
                  <T style={{ marginTop: 4, fontFamily: font.semibold }}>{a.title}</T>
                  <T numberOfLines={1} style={{ color: c.muted, fontSize: 14 }}>{a.detail}</T>
                </View>
                <T style={{ fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline", textTransform: "capitalize" }}>{k.action}</T>
              </Pressable>
            );
          })}
        </ListCard>
      )}

      <SectionTitle>App switches</SectionTitle>
      <AppSwitches access={access} refresh={refresh} />

      <SectionTitle>Mobile app versions</SectionTitle>
      <ListCard label="Mobile app versions">
        {(["android", "ios"] as const).map((p, i) => <AppVersion key={p} platform={p} row={versions.find((v) => v.platform === p)} first={i === 0} refresh={refresh} />)}
      </ListCard>

      <SectionTitle>Speed on your phone</SectionTitle>
      <Card style={{ padding: 16 }}>
        <Hint>
          How long your taps took in the last 7 days, until the screen&apos;s content was there. Only your own taps are timed, on the website and in the app ("App: …").
          &ldquo;Opening the app&rdquo; is from tapping the Home Screen icon until Home is showing.
        </Hint>
        {speed.length === 0 ? (
          <T style={{ marginTop: 12, fontFamily: font.semibold, fontSize: 14 }}>No taps timed yet. Use the app for a bit, then look again.</T>
        ) : (
          <View style={{ marginTop: 12 }} accessibilityLabel="Speed table">
            <View style={{ flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
              {["Screen", "Taps", "Usually", "Slowest 1 in 10"].map((h, i) => (
                <T key={h} style={{ flex: i === 3 ? 1.4 : i ? 0.9 : 1.8, textAlign: i ? "right" : "left", color: c.muted, fontSize: 12, fontFamily: font.semibold }}>{h}</T>
              ))}
            </View>
            {speed.map((r, i) => (
              <View key={r.route} style={{ flexDirection: "row", paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <T style={{ flex: 1.8, fontSize: 14 }}>{SPEED_SCREENS[r.route] ?? r.route}</T>
                <T style={{ flex: 0.9, textAlign: "right", fontSize: 14, color: c.muted }}>{r.taps}</T>
                <T style={{ flex: 0.9, textAlign: "right", fontSize: 14, fontFamily: font.semibold }}>{seconds(r.typical_ms)}</T>
                <T style={{ flex: 1.4, textAlign: "right", fontSize: 14, color: c.muted }}>{seconds(r.slow_ms)}</T>
              </View>
            ))}
          </View>
        )}
      </Card>

      <SectionTitle>Tools</SectionTitle>
      <Card style={{ padding: 16, gap: 12, alignItems: "flex-start" }}>
        <Hint>Everyone&apos;s Form updates by itself. Use this after fixing data by hand.</Hint>
        <Recalculate />
      </Card>
    </View>
  );
}

function Recalculate() {
  const [busy, setBusy] = useState(false);
  return (
    <SmallButton title={busy ? "Working…" : "Recalculate everyone's Form"} busy={busy} testID="admin-recalculate" onPress={async () => {
      setBusy(true);
      const r = await A.adminRefreshGrades();
      setBusy(false);
      Alert.alert(r.error ? "Couldn't do that" : "Done", r.error ?? "Form recalculated for everyone.");
    }} />
  );
}

const SWITCHES = [
  { key: "teams_open", title: "Anyone can start a team", hint: "Off: people ask, and you approve each one under Team requests." },
  { key: "matches_open", title: "Captains can add matches", hint: "Off: only you can add matches, in your own teams." },
  { key: "signups_open", title: "New players can sign up", hint: "Off: only numbers already on CricSplit can log in." },
  { key: "last_seen_captains", title: "Captains and treasurers can see Last seen", hint: "Off: only you see when players last opened CricSplit." },
  { key: "advance_open", title: "Players can pay in advance", hint: "Off: nobody can pay or be recorded for more than they owe right now." },
  { key: "reverse_open", title: "Captains can reverse payments", hint: "Off: only you can reverse an approved payment; captains don't see Reverse." },
  { key: "availability_open", title: "Captains can ask who's playing", hint: "Off: nobody sees Who's playing. Nothing already asked is deleted." },
  { key: "one_team_only", title: "One team per captain or treasurer", hint: "Off: one person can run several teams." },
  { key: "give_up_open", title: "Captains can give up on dues", hint: "Off: captains can only forgive what a leaver owes." },
] as const;

const ON_TEXT: Partial<Record<(typeof SWITCHES)[number]["key"], string>> = {
  signups_open: "On: any number can create an account.",
  last_seen_captains: "On: shown on their own squad's cards (never other teams, never to players). The Privacy page says so.",
  advance_open: "On: extra money is kept as credit for the player's next matches.",
  reverse_open: "On: captains and treasurers see Reverse in Payments → History (3-week limit).",
  availability_open: "On: captains ask before a match; players answer In, Out or Maybe.",
  one_team_only: "On: captain or treasurer of one open team only. You're exempt.",
  give_up_open: "On: Give up counts as unpaid and keeps the number off CricSplit for 6 months.",
};

function AppSwitches({ access, refresh }: { access: Data["access"]; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const value = {
    teams_open: access.teamsOpen, matches_open: access.matchesOpen, signups_open: access.signupsOpen, last_seen_captains: access.lastSeenCaptains,
    advance_open: access.advanceOpen, reverse_open: access.reverseOpen, availability_open: access.availabilityOpen,
    one_team_only: access.oneTeamOnly, give_up_open: access.giveUpOpen,
  };
  return (
    <ListCard label="App switches">
      {SWITCHES.map((s, i) => {
        const on = value[s.key];
        return (
          <View key={s.key} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <SwitchRow title={s.title} value={on} testID={`switch-${s.key}`}
              hint={on ? (ON_TEXT[s.key] ?? "On: everyone can.") : s.hint}
              onChange={async (next) => {
                const r = await A.adminSetSwitch(s.key, next);
                if (r.error) Alert.alert("Couldn't do that", r.error);
                await refresh();
              }} />
          </View>
        );
      })}
    </ListCard>
  );
}

const NAME = { android: "Android", ios: "iPhone" } as const;

function AppVersion({ platform, row, first, refresh }: { platform: "android" | "ios"; row?: AppVersionRow; first: boolean; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const [min, setMin] = useState(row?.min_supported_version ?? "0.0.0");
  const [latest, setLatest] = useState(row?.latest_version ?? "0.0.0");
  const [message, setMessage] = useState(row?.update_message ?? "");
  const [url, setUrl] = useState(row?.update_url ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <T style={{ fontFamily: font.semibold }}>{NAME[platform]}</T>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Oldest allowed" value={min} onChangeText={setMin} keyboardType="decimal-pad" testID={`appv-${platform}-min`} /></View>
        <View style={{ flex: 1 }}><Field label="Latest" value={latest} onChangeText={setLatest} keyboardType="decimal-pad" /></View>
      </View>
      <Field label="Update message" optional value={message} onChangeText={setMessage} maxLength={200}
        placeholder="This version is too old. Please update to keep using CricSplit." />
      <Field label="Update link" optional value={url} onChangeText={setUrl} maxLength={500} autoCapitalize="none" keyboardType="url"
        placeholder={platform === "android" ? "https://expo.dev/… (latest APK, later the Play link)" : "https://apps.apple.com/…"} />
      <View style={{ alignItems: "flex-start" }}>
        <SmallButton title={busy ? "Saving…" : `Save ${NAME[platform]}`} busy={busy} onPress={async () => {
          setBusy(true);
          const r = await A.adminSetAppVersion({ platform, min, latest, message, url });
          setBusy(false);
          Alert.alert(r.error ? "Couldn't save" : "Saved", r.error ?? "Saved. Apps check this when they start.");
          if (!r.error) await refresh();
        }} />
      </View>
    </View>
  );
}

function Money({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "owe" | "gold" }) {
  const c = useColors();
  return (
    <View style={{ width: "50%", paddingRight: 12 }}>
      <LabelMono style={{ fontSize: 10 }}>{label}</LabelMono>
      <Text style={{ marginTop: 2, fontFamily: font.semibold, fontSize: 18, color: tone === "owe" ? c.owe : tone === "gold" ? c.goldInk : c.ink, fontVariant: ["tabular-nums"] }}>{value}</Text>
      {sub ? <T style={{ color: c.muted, fontSize: 12 }}>{sub}</T> : null}
    </View>
  );
}


const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// The weekly chart (src/app/admin/WeeklyChart.tsx): collected (solid, filled) against new dues (dashed).
const W = 320, H = 120, PAD_T = 26, PAD_B = 4;
const shortWeek = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

function smooth(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  const clamp = (y: number) => Math.min(H - PAD_B, Math.max(PAD_T, y));
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${clamp(c1[1]).toFixed(1)} ${c2[0].toFixed(1)} ${clamp(c2[1]).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export function WeeklyChart({ rows }: { rows: Data["weeks"] }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  if (rows.length < 2) return null;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.collected_paise, r.dues_paise)));
  const x = (i: number) => (i / (rows.length - 1)) * W;
  const y = (v: number) => H - PAD_B - (v / max) * (H - PAD_T - PAD_B);
  const col = rows.map((r, i) => [x(i), y(r.collected_paise)] as [number, number]);
  const due = rows.map((r, i) => [x(i), y(r.dues_paise)] as [number, number]);
  const last = col[col.length - 1];
  const lastRow = rows[rows.length - 1];
  const tipLeft = Math.min(0.84, Math.max(0.16, last[0] / W));
  return (
    <View style={{ marginTop: 16 }} accessible accessibilityLabel={`Collected each week for the last ${rows.length} weeks; this week ${formatRupees(lastRow.collected_paise)}`}>
      <View style={{ height: H }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="wk-area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#fff" stopOpacity={0.22} /><Stop offset="1" stopColor="#fff" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={`M0 ${y(max / 2)}H${W}M0 ${y(max)}H${W}`} stroke="rgba(255,255,255,0.08)" strokeWidth={1} fill="none" />
          <Path d={`${smooth(col)} L${W} ${H} L0 ${H}Z`} fill="url(#wk-area)" />
          <Path d={smooth(due)} stroke="rgba(255,255,255,0.4)" strokeWidth={1.4} strokeDasharray="3 4" fill="none" />
          <Path d={smooth(col)} stroke="#fff" strokeWidth={2} fill="none" />
        </Svg>
        {width > 0 && (
          <>
            <View style={{ position: "absolute", left: (last[0] / W) * width - 5, top: (last[1] / H) * H - 5, width: 10, height: 10, borderRadius: 5,
              backgroundColor: "#fff", borderWidth: 6, borderColor: "rgba(255,255,255,0.18)", transform: [{ scale: 1 }] }} />
            <View style={{ position: "absolute", top: -8, left: tipLeft * width, transform: [{ translateX: -40 }], width: 80, alignItems: "center" }}>
              <Text style={{ backgroundColor: "#fff", color: "#0b0f14", borderRadius: 999, overflow: "hidden", paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontFamily: font.bold }}>
                {formatRupees(lastRow.collected_paise)}
              </Text>
            </View>
          </>
        )}
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between" }}>
        <LabelMono style={{ fontSize: 10 }}>{shortWeek(rows[0].week)}</LabelMono>
        <LabelMono style={{ fontSize: 10 }}>{shortWeek(rows[Math.floor(rows.length / 2)].week)}</LabelMono>
        <LabelMono style={{ fontSize: 10 }} color={c.ink}>This week</LabelMono>
      </View>
      <View style={{ marginTop: 10, flexDirection: "row", gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ height: 2, width: 16, borderRadius: 1, backgroundColor: "#fff" }} /><T style={{ color: c.muted, fontSize: 12 }}>Collected</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 16, borderTopWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.5)" }} /><T style={{ color: c.muted, fontSize: 12 }}>New dues</T>
        </View>
      </View>
    </View>
  );
}
