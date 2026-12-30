import DateTimePicker from "@react-native-community/datetimepicker";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";
import { ago, PER_PAGE } from "@shared/admin";
import { shortDate, shortDateTime, todayIST } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { failReason } from "@shared/whatsapp";
import { CheckIcon } from "@/components/icons";
import { Button, Card, Chip, EmptyState, Field, Hint, ListCard, ListSkeleton, SectionTitle, SmallButton, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { loadAdminActivity, loadAdminAnnouncements, loadAdminLogins, loadAdminMatches, loadAdminMessages, type AdminMessage } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { FilterPills, Pager, SearchBox, TeamFilter } from "./kit";
import type { Go } from "./Overview";
import { Press } from "@/components/Press";

type Params = Record<string, string | undefined>;
const pageOf = (p?: string) => Math.max(1, Number(p) || 1);
const UUID = /^[0-9a-f-]{36}$/i;

function useTeamName(team?: string) {
  return useQuery({
    queryKey: ["admin", "teamName", team], enabled: !!team,
    queryFn: async () => ((await supabase.from("teams").select("name").eq("id", team!).maybeSingle()).data?.name as string | undefined) ?? "This team",
  }).data;
}

const MATCH_STATUS = [
  { value: "all", label: "All" },
  { value: "finalized", label: "Completed" },
  { value: "draft", label: "Drafts" },
  { value: "old_drafts", label: "Old drafts" },
];

/** Admin Matches (src/app/admin/matches/page.tsx). */
export function Matches({ params, go }: { params: Params; go: Go }) {
  const c = useColors();
  const status = MATCH_STATUS.some((s) => s.value === params.status) ? params.status! : "all";
  const team = params.team && UUID.test(params.team) ? params.team : undefined;
  const q = params.q ?? "";
  const page = pageOf(params.page);
  const teamName = useTeamName(team);
  const list = useQuery({ queryKey: ["admin", "matches", status, team, q, page], queryFn: () => loadAdminMatches({ status, team, q, page }) });
  const set = (change: Params) => go("matches", { status: status === "all" ? undefined : status, team, q: q || undefined, ...change });
  return (
    <View>
      <SearchBox value={q} placeholder="Search by team or opponent" onSearch={(v) => set({ q: v || undefined })} />
      <View style={{ marginTop: 12, gap: 8 }}>
        <FilterPills label="Status" options={MATCH_STATUS} active={status} onChange={(v) => set({ status: v === "all" ? undefined : v })} />
        {teamName && <TeamFilter name={teamName} onClear={() => set({ team: undefined })} />}
      </View>
      {!list.data ? <ListSkeleton error={list.error} onRetry={() => list.refetch()} /> : list.data.rows.length === 0 ? (
        <View style={{ marginTop: 16 }}>
          <EmptyState title="No matches found">{status === "old_drafts" ? "No drafts are older than a week." : "Try another filter."}</EmptyState>
        </View>
      ) : (
        <>
          <ListCard label="Matches" style={{ marginTop: 16 }}>
            {list.data.rows.map((m, i) => {
              const [day, ...rest] = shortDate(m.match_date).split(" ");
              return (
                <Pressable key={m.match_id} onPress={() => router.push(`/match/${m.match_id}`)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12,
                    borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.wash : undefined })}>
                  <View style={{ width: 48, alignItems: "center" }}>
                    <T style={{ fontSize: 18, fontFamily: font.semibold, lineHeight: 20 }}>{day}</T>
                    <T style={{ fontSize: 12, fontFamily: font.semibold, color: c.muted }}>{rest.join(" ")}</T>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{m.team_name} vs {m.opponent || "TBD"}</T>
                    <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
                      {m.players} player{m.players === 1 ? "" : "s"}{m.waived ? `, ${m.waived} free` : ""}, {m.costs} cost{m.costs === 1 ? "" : "s"}{m.venue ? `. ${m.venue}` : ""}
                    </T>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <T style={{ fontSize: 14, fontFamily: font.semibold, fontVariant: ["tabular-nums"] }}>{formatRupees(m.total_paise)}</T>
                    {m.status === "finalized" ? <Chip tone="green">Completed</Chip> : <Chip tone={m.old_draft ? "gold" : "neutral"}>{m.old_draft ? "Old draft" : "Draft"}</Chip>}
                  </View>
                </Pressable>
              );
            })}
          </ListCard>
          <Pager total={list.data.total} page={page} perPage={PER_PAGE} onPage={(n) => set({ page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </View>
  );
}

const DOT = { neutral: "line", green: "turf", gold: "#e7b43c", red: "ball" } as const;

/** Admin Activity (src/app/admin/activity/page.tsx): plain sentences only, never the stored before/after data. */
export function Activity({ params, go }: { params: Params; go: Go }) {
  const c = useColors();
  const team = params.team && UUID.test(params.team) ? params.team : undefined;
  const page = pageOf(params.page);
  const [now] = useState(() => Date.now());
  const list = useQuery({ queryKey: ["admin", "activity", team, page], queryFn: () => loadAdminActivity({ team, page }) });
  const teamName = team ? list.data?.items[0]?.teamName ?? "This team" : null;
  const dot = (t: keyof typeof DOT) => (t === "gold" ? DOT.gold : t === "neutral" ? c.line : t === "green" ? "#1fae6b" : c.ball);
  return (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Hint>Every change anyone made, newest first.</Hint>
        {teamName && <TeamFilter name={teamName} onClear={() => go("activity")} />}
      </View>
      {!list.data ? <ListSkeleton error={list.error} onRetry={() => list.refetch()} /> : list.data.items.length === 0 ? (
        <View style={{ marginTop: 16 }}><EmptyState title="Nothing yet">Changes to teams, matches and payments show up here.</EmptyState></View>
      ) : (
        <>
          <ListCard label="Activity" style={{ marginTop: 12 }}>
            {list.data.items.map((a, i) => (
              <View key={a.id} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ marginTop: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: dot(a.tone) }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={{ fontFamily: font.semibold }}>{a.text}</T>
                  <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
                    {a.who}
                    {a.teamName && !team ? (
                      <>{" in "}<T onPress={() => go("activity", { team: a.teamId ?? undefined })} style={{ color: c.pitch, fontSize: 12, fontFamily: font.semibold }}>{a.teamName}</T></>
                    ) : null}
                  </T>
                </View>
                <T style={{ color: c.muted, fontSize: 12 }}>{ago(a.at, now)}</T>
              </View>
            ))}
          </ListCard>
          <Pager total={list.data.total} page={page} perPage={PER_PAGE} onPage={(n) => go("activity", { team, page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </View>
  );
}

const WHAT: Record<string, string> = {
  payment_approved: "Payment approved", dues_reminder: "Reminder", team_invite: "Team invite", amount_changed: "Amount changed",
  payment_not_received: "Payment not received", match_due: "Match finalized, QR code",
  account_changed: "Account change notice", account_changed_email: "Account change notice (email)",
};
const STAGE = ["", "day 2", "day 5", "week 2", "week 3", "week 4"];

/** Admin Messages (src/app/admin/messages/page.tsx): the WhatsApp log, and send due reminders now. */
/** Sent / Delivered / Read (WhatsApp's ticks, section Q) / Failed / Skipped, as on the website. Emails have no ticks. */
function tick(r: AdminMessage): { text: string; tone: "green" | "neutral" | "red"; marks: string } {
  if (r.status === "failed") return { text: "Failed", tone: "red", marks: "" };
  if (r.status === "skipped") return { text: "Skipped", tone: "neutral", marks: "" };
  if (r.template.endsWith("_email")) return { text: "Sent", tone: "green", marks: "" };
  if (r.read_at) return { text: "Read", tone: "green", marks: "✓✓" };
  if (r.delivered_at) return { text: "Delivered", tone: "green", marks: "✓✓" };
  return { text: "Sent", tone: "neutral", marks: "✓" };
}

export function Messages({ params, go }: { params: Params; go: Go }) {
  const c = useColors();
  const page = pageOf(params.page);
  const [now] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const list = useQuery({ queryKey: ["admin", "messages", page], queryFn: () => loadAdminMessages(page) });
  return (
    <View>
      <Card style={{ padding: 16, gap: 12, alignItems: "flex-start" }}>
        <Hint>
          Reminders go out by themselves at about 11 am on cricsplit.com: 2 and 5 days after a match is finalized, then weekly up to
          3 more. Send any that are due right now:
        </Hint>
        <SmallButton title={busy ? "Sending…" : "Send due reminders now"} busy={busy} testID="admin-run-reminders" onPress={async () => {
          setBusy(true);
          const r = await A.adminRunReminders();
          await list.refetch();
          setBusy(false);
          Alert.alert(r.error ? "Couldn't send" : "Done", r.error ?? "Any reminders that were due are listed below.");
        }} />
      </Card>
      {list.data?.totals && (
        <Card style={{ padding: 16, marginTop: 16, gap: 4 }}>
          <T style={{ fontFamily: font.semibold }} testID="message-totals">
            {`Last 30 days: ${list.data.totals.sent} sent, ${list.data.totals.delivered} delivered, ${list.data.totals.read} read`}
            {list.data.totals.failed > 0 ? <T style={{ color: c.owe, fontFamily: font.semibold }}>{`, ${list.data.totals.failed} failed`}</T> : null}
          </T>
          <T style={{ color: c.muted, fontSize: 12 }}>
            WhatsApp only. Delivered includes read. “Read” shows only for players with read receipts on; messages sent before 3 Dec 2026 stay “Sent”.
          </T>
        </Card>
      )}
      {!list.data ? <ListSkeleton error={list.error} onRetry={() => list.refetch()} /> : list.data.rows.length === 0 ? (
        <View style={{ marginTop: 16 }}><EmptyState title="No messages yet">Approvals, invites and reminders sent on WhatsApp show up here.</EmptyState></View>
      ) : (
        <>
          <ListCard label="WhatsApp messages" style={{ marginTop: 16 }}>
            {list.data.rows.map((r: AdminMessage, i) => (
              <View key={r.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={{ fontFamily: font.semibold }}>
                    {WHAT[r.template] ?? r.template}{r.template === "dues_reminder" && r.stage ? `, ${STAGE[r.stage] ?? ""}` : ""}
                    <T style={{ color: c.muted }}> to {r.player_name}</T>
                  </T>
                  <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
                    {r.template.startsWith("account_changed") ? "Account safety notice" : r.team_name ?? "Team deleted"}
                    {r.amount_paise ? `, ${formatRupees(Number(r.amount_paise))}` : ""}{r.detail ? `. ${r.status === "failed" ? failReason(r.detail) : r.detail}` : ""}
                  </T>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  {(() => {
                    const k = tick(r);
                    return <Chip tone={k.tone}>{k.marks ? `${k.marks} ${k.text}` : k.text}</Chip>;
                  })()}
                  <T style={{ color: c.muted, fontSize: 12 }}>{ago(r.created_at, now)}</T>
                </View>
              </View>
            ))}
          </ListCard>
          <Pager total={list.data.total} page={page} perPage={PER_PAGE} onPage={(n) => go("messages", { page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </View>
  );
}

/** Admin Login changes (src/app/admin/logins/page.tsx): masked number and email changes; undo within 7 days. */
export function Logins() {
  const c = useColors();
  const [now] = useState(() => Date.now());
  const list = useQuery({ queryKey: ["admin", "logins"], queryFn: loadAdminLogins });
  return (
    <View>
      <Hint style={{ marginBottom: 12 }}>
        Number and email changes from the last 30 days. If a player says &quot;that wasn&apos;t me&quot;, check it&apos;s really them (call the old
        number, ask about their team), then undo within 7 days. Undoing puts the old number or email back and logs them out everywhere.
      </Hint>
      {!list.data ? <ListSkeleton error={list.error} onRetry={() => list.refetch()} /> : list.data.length === 0 ? (
        <EmptyState title="No login changes">Number and email changes show up here.</EmptyState>
      ) : (
        <ListCard label="Login changes">
          {list.data.map((r, i) => (
            <View key={r.id} style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={{ fontFamily: font.semibold }}>
                    {r.player_name} <T style={{ color: c.muted }}>changed their {r.kind === "phone" ? "number" : "email"}</T>
                  </T>
                  <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>{r.old_masked ?? "(wiped after 7 days)"} → {r.new_masked ?? "(wiped after 7 days)"}</T>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  {r.undone_at && <Chip tone="gold">Undone</Chip>}
                  <T style={{ color: c.muted, fontSize: 12 }}>{ago(r.changed_at, now)}</T>
                </View>
              </View>
              {r.can_undo && <UndoChange id={r.id} old={r.old_masked} refresh={() => list.refetch()} />}
            </View>
          ))}
        </ListCard>
      )}
    </View>
  );
}

function UndoChange({ id, old, refresh }: { id: number; old: string | null; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ gap: 8, alignItems: "flex-start" }}>
      <Press onPress={() => setChecked(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }}
        style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: checked ? c.pitch : c.muted,
          backgroundColor: checked ? c.pitch : undefined, alignItems: "center", justifyContent: "center" }}>
          {checked && <CheckIcon size={12} color="#fff" />}
        </View>
        <T style={{ flex: 1, fontSize: 14 }}>I&apos;ve checked with the player that this change wasn&apos;t them.</T>
      </Press>
      <SmallButton title={busy ? "Undoing…" : `Undo: back to ${old}`} busy={busy} onPress={async () => {
        setBusy(true);
        const r = await A.adminUndoContactChange(id, checked);
        setBusy(false);
        if (r.error) return Alert.alert("Couldn't undo", r.error);
        await refresh();
      }} />
    </View>
  );
}

const PLACES = [
  { value: "both", label: "Both", hint: "Landing page and players' Home" },
  { value: "landing", label: "Landing page", hint: "People who aren't logged in" },
  { value: "home", label: "Players' Home", hint: "Logged-in players only" },
] as const;
const WHERE = { both: "Landing page and Home", landing: "Landing page", home: "Players' Home" } as const;

/** Admin Announcements (src/app/admin/announcements/page.tsx). */
export function Announcements() {
  const c = useColors();
  const list = useQuery({ queryKey: ["admin", "announcements"], queryFn: loadAdminAnnouncements });
  const [ending, setEnding] = useState(false);
  if (!list.data) return <ListSkeleton error={list.error} onRetry={() => list.refetch()} />;
  const current = list.data.find((r) => r.showing);
  const past = list.data.filter((r) => r !== current);
  return (
    <View>
      {current ? (
        <Card style={{ padding: 16 }} testID="admin-announcement-now">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Chip tone="green">Showing now</Chip>
            <T style={{ flexShrink: 1, color: c.muted, fontSize: 12 }}>{WHERE[current.place]}{current.ends_at ? `, until ${shortDateTime(current.ends_at)}` : ""}</T>
          </View>
          <T style={{ marginTop: 8, fontFamily: font.semibold }}>{current.title}</T>
          <T style={{ marginTop: 2, color: c.muted, fontSize: 14 }}>{current.body}</T>
          <View style={{ marginTop: 12, alignItems: "flex-start" }}>
            <SmallButton title={ending ? "Taking down…" : "Take down"} danger busy={ending} onPress={async () => {
              setEnding(true);
              const r = await A.adminEndAnnouncement(current.id);
              await list.refetch();
              setEnding(false);
              Alert.alert(r.error ? "Couldn't do that" : "Done", r.error ?? "Announcement taken down.");
            }} />
          </View>
        </Card>
      ) : <Card style={{ padding: 16 }}><Hint>No announcement is showing.</Hint></Card>}

      <SectionTitle>New announcement</SectionTitle>
      <NewAnnouncement refresh={() => list.refetch()} />

      {past.length > 0 && (
        <>
          <SectionTitle>Earlier</SectionTitle>
          <ListCard>
            {past.map((r, i) => (
              <View key={r.id} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <T style={{ fontFamily: font.semibold }}>{r.title}</T>
                <T numberOfLines={2} style={{ marginTop: 2, color: c.muted, fontSize: 14 }}>{r.body}</T>
                <T style={{ marginTop: 4, color: c.muted, fontSize: 12 }}>
                  {WHERE[r.place]}. Posted {shortDateTime(r.created_at)}
                  {r.ended_at ? `, taken down ${shortDateTime(r.ended_at)}` : r.ends_at ? `, ended ${shortDateTime(r.ends_at)}` : ""}.
                </T>
              </View>
            ))}
          </ListCard>
        </>
      )}
    </View>
  );
}

function NewAnnouncement({ refresh }: { refresh: () => Promise<unknown> }) {
  const c = useColors();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [place, setPlace] = useState<string>("both");
  const [until, setUntil] = useState("");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = todayIST();
  return (
    <Card style={{ padding: 16, gap: 16 }}>
      <Hint>Plain text, no links. It replaces the one showing now. Players can close it with ✕; a new announcement shows again.</Hint>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} placeholder="New: Terms of Service" testID="ann-title" />
      <Field label="Message" value={body} onChangeText={setBody} maxLength={400} multiline numberOfLines={4} testID="ann-body"
        style={{ minHeight: 100, textAlignVertical: "top" }} placeholder="We've added Terms of Service. Have a read in Profile, under Help & account." />
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Where it shows">
        <T style={{ fontSize: 13, fontFamily: font.semibold, color: c.muted, textTransform: "capitalize" }}>Where it shows</T>
        {PLACES.map((p) => {
          const on = place === p.value;
          return (
            <Press key={p.value} onPress={() => setPlace(p.value)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: on ? c.pitch : c.muted, alignItems: "center", justifyContent: "center" }}>
                {on && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.pitch }} />}
              </View>
              <View>
                <T style={{ fontSize: 14, fontFamily: font.semibold }}>{p.label}</T>
                <T style={{ fontSize: 12, color: c.muted }}>{p.hint}</T>
              </View>
            </Press>
          );
        })}
      </View>
      <View style={{ gap: 6 }}>
        <T style={{ fontSize: 13, fontFamily: font.semibold, color: c.muted }}>
          <T style={{ fontSize: 13, fontFamily: font.semibold, color: c.muted, textTransform: "capitalize" }}>Show until</T> (optional, to the end of that day)
        </T>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <SmallButton title={until ? shortDate(until) : "Pick a date"} onPress={() => setPicking(true)} />
          {until ? <Press onPress={() => setUntil("")} accessibilityRole="button"><T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold }}>Clear</T></Press> : null}
        </View>
        {picking && (
          <DateTimePicker value={new Date(`${until || today}T12:00:00`)} mode="date" minimumDate={new Date(`${today}T00:00:00`)}
            display={Platform.OS === "ios" ? "inline" : "default"}
            onChange={(e, d) => { setPicking(Platform.OS === "ios"); if (e.type === "set" && d) setUntil(d.toISOString().slice(0, 10)); }} />
        )}
      </View>
      <View>
        <Button title="Post announcement" busyTitle="Posting…" busy={busy} testID="ann-post" onPress={async () => {
          setBusy(true);
          const r = await A.adminPostAnnouncement({ title, body, place, until });
          setBusy(false);
          if (r.error) return Alert.alert("Couldn't post", r.error);
          setTitle(""); setBody(""); setUntil(""); setPlace("both");
          await refresh();
          Alert.alert("Posted", "It shows straight away.");
        }} />
      </View>
    </Card>
  );
}
