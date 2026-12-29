import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { ago, SPEED_SCREENS, type AdminAttention } from "@shared/admin";
import { formatRupees } from "@shared/money/split";
import { AlertIcon, CheckIcon, ChevronIcon, ClockIcon, DocIcon, PeopleIcon, TrashIcon } from "@/components/icons";
import { Card, Chip, EmptyState, Field, Hint, ListCard, SectionTitle, SmallButton, SwitchRow, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import type { AppVersionRow, loadAdminOverview } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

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
  const { o, attention, weeks, counts } = data;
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

  const k3 = (n: number) => String(n);
  return (
    <View>
      {attention.length === 0 ? (
        <Card style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }} testID="admin-all-clear">
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.pitch, alignItems: "center", justifyContent: "center" }}>
            <CheckIcon size={16} color="#fff" strokeWidth={3} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>All Clear</T>
            <T style={{ color: c.muted, fontSize: 14 }}>Nothing needs you right now. Old payments, old drafts, team requests, captains who can&apos;t log in and deletions show up here.</T>
          </View>
        </Card>
      ) : (
        <>
          <View style={{ marginBottom: 11, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <T style={{ fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4 }}>Needs Attention</T>
            <Chip tone="gold">{String(attention.length)}</Chip>
          </View>
          <Card style={{ paddingHorizontal: 18 }} testID="admin-attention">
            {attention.map((a, i) => {
              const k = KIND[a.kind] ?? OTHER;
              const Icon = a.kind === "review" ? ClockIcon : a.kind === "captain" || a.kind === "team_request" ? PeopleIcon : a.kind === "draft" ? DocIcon : a.kind === "deletion" ? TrashIcon : AlertIcon;
              return (
                <Pressable key={`${a.kind}-${a.ref_id}`} onPress={() => open(a)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.7 : 1,
                    borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
                  <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center",
                    backgroundColor: k.tone === "red" ? c.ballSoft : k.tone === "gold" ? c.goldSoft : c.wash }}>
                    <Icon size={20} color={k.tone === "red" ? c.owe : k.tone === "gold" ? c.goldInk : c.ink} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T style={{ fontFamily: font.semibold }}>{a.title}</T>
                    <T style={{ color: c.muted, fontSize: 14 }}>{a.detail}</T>
                    <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Chip tone={k.tone}>{k.chip}</Chip>
                      <T style={{ color: c.muted, fontSize: 13 }}>{ago(a.since, now)}</T>
                    </View>
                  </View>
                  <ChevronIcon size={18} color={c.muted} />
                </Pressable>
              );
            })}
          </Card>
        </>
      )}

      <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", gap: 10 }} accessibilityLabel="Admin sections">
        <Tile label="Players" value={k3(o.players_registered + o.players_not_registered)} sub={`${o.players_registered} verified, ${o.new_players_7d} new`} onPress={() => go("players")} />
        <Tile label="Teams" value={k3(o.teams_active)} sub={o.teams_closed ? `${o.teams_closed} closed` : "None closed"} onPress={() => go("teams")} />
        <Tile label="Matches" value={k3(o.matches_finalized + o.matches_draft)} sub={`${o.matches_draft} draft${o.matches_draft === 1 ? "" : "s"}, ${o.matches_7d} this week`} onPress={() => go("matches")} />
        <Tile label="Reports" value={k3(counts.reports)} sub="To look at" onPress={() => Alert.alert("Reports", "Open Admin, Reports on the website to look at them.")} />
        <Tile label="Team Requests" value={k3(counts.requests)} sub="To answer" onPress={() => Alert.alert("Team Requests", "Open Admin, Team Requests on the website to answer them.")} />
        <Tile label="Login Changes" value={k3(counts.logins)} sub="30 days" onPress={() => go("logins")} />
      </View>

      <SectionTitle>Money</SectionTitle>
      <Card style={{ padding: 18 }} testID="admin-money">
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14, marginBottom: 16 }}>
          <Fig label="Match Costs" value={formatRupees(o.costs_paise)} />
          <Fig label="Collected" value={formatRupees(o.collected_paise)} sub={`${collectedShare}% of costs`} />
          <Fig label="Still Owed" value={formatRupees(o.outstanding_paise)} tone={o.outstanding_paise > 0 ? "owe" : undefined} />
          {o.in_review > 0 && <Fig label="In Review" value={formatRupees(o.in_review_paise)} sub={`${o.in_review} payment${o.in_review === 1 ? "" : "s"}`} tone="gold" />}
        </View>
        <WeeklyLines rows={weeks} />
      </Card>

      <SectionTitle>Run the App</SectionTitle>
      <Card style={{ paddingHorizontal: 18 }}>
        <RunRow title="App Switches" hint="Switches, app versions, speed and tools" onPress={() => go("switches")} first testID="admin-switches" />
        <RunRow title="Announcements" hint={counts.showing ? `Showing: ${counts.showing}` : "None showing"} onPress={() => go("announcements")} />
        <RunRow title="WhatsApp Messages" hint={`${counts.sent} sent in 30 days`} onPress={() => go("messages")} />
        <RunRow title="Activity" hint="Every change, newest first" onPress={() => go("activity")} />
      </Card>
    </View>
  );
}

/** A square on the Admin home that opens a section (website `Tile`). */
function Tile({ label, value, sub, onPress }: { label: string; value: string; sub: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} testID={`tile-${label.toLowerCase().replace(/ /g, "-")}`}
      style={({ pressed }) => ({ flexBasis: "30%", flexGrow: 1, minHeight: 124, borderRadius: 24, backgroundColor: c.card, padding: 14, opacity: pressed ? 0.8 : 1,
        borderWidth: 1, borderColor: c.line })}>
      <T style={{ fontSize: 30, fontFamily: font.regular, fontVariant: ["tabular-nums"] }}>{value}</T>
      <T style={{ marginTop: 6, fontFamily: font.medium, fontSize: 15 }}>{label}</T>
      <T style={{ color: c.muted, fontSize: 13 }}>{sub}</T>
    </Pressable>
  );
}

function Fig({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "owe" | "gold" }) {
  const c = useColors();
  return (
    <View style={{ width: "50%", paddingRight: 8 }}>
      <T style={{ color: c.muted, fontSize: 14 }}>{label}</T>
      <T style={{ fontSize: 22, fontFamily: font.medium, color: tone === "owe" ? c.owe : tone === "gold" ? c.goldInk : c.ink, fontVariant: ["tabular-nums"] }}>{value}</T>
      {sub ? <T style={{ color: c.muted, fontSize: 13 }}>{sub}</T> : null}
    </View>
  );
}

function RunRow({ title, hint, onPress, first, testID }: { title: string; hint: string; onPress: () => void; first?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={({ pressed }) => ({ minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1, borderTopWidth: first ? 0 : 1, borderTopColor: c.line })}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontFamily: font.semibold }}>{title}</T>
        <T style={{ color: c.muted, fontSize: 14 }}>{hint}</T>
      </View>
      <ChevronIcon size={18} color={c.muted} />
    </Pressable>
  );
}

/** Collected and new dues each week, as the website's chart: two lines on a light card. */
function WeeklyLines({ rows }: { rows: Data["weeks"] }) {
  const c = useColors();
  if (rows.length < 2) return null;
  const top = Math.max(1, ...rows.map((r) => Math.max(r.collected_paise, r.dues_paise)));
  // A round top line, with a round half way (₹20,000 and ₹10,000), as the website's chart.
  const step = 10 ** Math.floor(Math.log10(top));
  let max = Math.ceil(top / step) * step;
  if ((max / step) % 2) max += step;
  const w = 300;
  const h = 150;
  const x = (i: number) => (i / (rows.length - 1)) * w;
  const y = (v: number) => h - (v / max) * h;
  const line = (k: "collected_paise" | "dues_paise") => rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(r[k]).toFixed(1)}`).join(" ");
  const blue = "#2f6fdf";
  const orange = "#e8742c";
  const last = rows[rows.length - 1];
  return (
    <View accessible accessibilityLabel={`Collected each week for the last ${rows.length} weeks; this week ${formatRupees(last.collected_paise)}`}>
      <View style={{ flexDirection: "row", gap: 16, marginBottom: 10 }}>
        {[["Collected", blue], ["New Dues", orange]].map(([t, col]) => (
          <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: col }} /><T style={{ color: c.muted, fontSize: 14 }}>{t}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row" }}>
        <View style={{ height: h, justifyContent: "space-between", paddingRight: 8 }}>
          <T style={{ color: c.muted, fontSize: 11 }}>{formatRupees(max)}</T>
          <T style={{ color: c.muted, fontSize: 11 }}>{formatRupees(max / 2)}</T>
          <T style={{ color: c.muted, fontSize: 11 }}> </T>
        </View>
        <View style={{ flex: 1 }}>
          <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
            <Path d={`M0 0.5H${w}M0 ${h / 2}H${w}`} stroke={c.line} strokeWidth={1} fill="none" />
            <Path d={line("dues_paise")} stroke={orange} strokeWidth={2} fill="none" />
            <Path d={line("collected_paise")} stroke={blue} strokeWidth={2} fill="none" />
          </Svg>
          <View style={{ marginTop: 6, flexDirection: "row", justifyContent: "space-between" }}>
            <T style={{ color: c.muted, fontSize: 12 }}>{shortWeek(rows[0].week)}</T>
            <T style={{ color: c.muted, fontSize: 12 }}>This week</T>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Admin → App Switches (website /admin/switches): the switches, app versions, speed on your phone and tools. */
export function Switches({ data, refresh }: { data: Data; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const { access, speed, versions } = data;
  return (
    <View>
      <SectionTitle first>App Switches</SectionTitle>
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

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// The weekly chart: week labels.
const shortWeek = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

