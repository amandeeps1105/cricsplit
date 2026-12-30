import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { LIMITS } from "@shared/text-rules";
import { ago, lastSeenText, PER_PAGE, PLAYER_SORTS, type AdminPlayer, type AdminTeamRow, type PlayerSort } from "@shared/admin";
import { shortDate } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { CheckIcon } from "@/components/icons";
import { Avatar, Button, Card, Chip, ConfirmButton, EmptyState, Field, GradeBadge, Hint, ListCard, ListSkeleton, SectionTitle, Select, SmallButton, T, TeamBadge } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { findAdminPlayer, loadAdminPlayers, loadAdminRoster, loadAdminStanding, loadAdminTeams, type FoundPlayer, type StandingEvent, type StandingRow } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { FilterPills, Pager, SearchBox } from "./kit";
import type { Go } from "./Overview";
import { Press } from "@/components/Press";

const STATUS = [
  { value: "all", label: "All" },
  { value: "registered", label: "Verified" },
  { value: "not_registered", label: "Not verified" },
  { value: "deletion_pending", label: "Deletion pending" },
  { value: "deleted", label: "Deleted" },
  { value: "duplicates", label: "Possible duplicates" },
  { value: "standing", label: "Warned, held, banned or flagged" },
];
const GRADES = ["any", "A+", "A", "B", "C", "D", "E", "unrated"];
const STATUS_CHIP: Record<AdminPlayer["status"], { text: string; tone: "green" | "neutral" | "gold" | "red" }> = {
  registered: { text: "Verified", tone: "green" },
  not_registered: { text: "Not verified", tone: "neutral" },
  deletion_pending: { text: "Deletion pending", tone: "gold" },
  deleted: { text: "Deleted", tone: "red" },
};

const EVENT: Record<StandingEvent["kind"], string> = {
  warning: "Warning", hold: "Hold, 14 days", ban: "Ban", hold_lifted: "Hold lifted", ban_lifted: "Ban lifted",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

const usePicked = (id: string | null) =>
  useQuery({ queryKey: ["admin", "player", id], queryFn: () => (id ? findAdminPlayer(id) : null), enabled: !!id });

type RowPlayer = Pick<AdminPlayer, "player_id" | "full_name" | "avatar_url" | "phone" | "phone_verified" | "email" | "email_verified"
  | "status" | "teams" | "pay_grade" | "owes_paise" | "last_active"> & { rated: boolean };

/**
 * Admin Players (src/app/admin/players/page.tsx): search, filters, sort by Last seen, fix, merge, block, delete, and
 * warn / hold / ban / lift. Numbers and emails come masked.
 */
export function Players({ params, go }: { params: Record<string, string | undefined>; go: Go }) {
  const c = useColors();
  const filter = STATUS.some((s) => s.value === params.filter) ? params.filter! : "all";
  const grade = GRADES.includes(params.grade ?? "") && params.grade !== "any" ? params.grade : undefined;
  const q = params.q ?? "";
  const page = Math.max(1, Number(params.page) || 1);
  const sort: PlayerSort = PLAYER_SORTS.find((x) => x.value === params.sort)?.value ?? "recent";
  const [edit, setEdit] = useState<string | null>(null);
  const [standingFor, setStandingFor] = useState<string | null>(null);
  const [keep, setKeep] = useState<string | null>(null);
  const [remove, setRemove] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const list = useQuery({ queryKey: ["admin", "players", filter, grade, q, page, sort], queryFn: () => loadAdminPlayers({ q, filter, grade, page, sort }) });
  const editQ = usePicked(edit), keepQ = usePicked(keep), removeQ = usePicked(remove), standingQ = usePicked(standingFor);
  const set = (change: Record<string, string | undefined>) => go("players", {
    filter: filter === "all" ? undefined : filter, grade, q: q || undefined, sort: sort === "recent" ? undefined : sort, page: undefined, ...change,
  });
  const refresh = () => list.refetch();
  const dupMode = filter === "duplicates";
  const standingMode = filter === "standing";

  const header = (
    <View style={{ gap: 8 }}>
      <SearchBox value={q} placeholder="Search by name or number" onSearch={(v) => set({ q: v || undefined })} />
      <View style={{ marginTop: 4, gap: 8 }}>
        <FilterPills label="Status" options={STATUS} active={filter} onChange={(v) => set({ filter: v === "all" ? undefined : v })} />
        {!dupMode && !standingMode && (
          // Form and sort as two drop-downs side by side, as the website.
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Select label="Form" value={grade ?? "any"} onChange={(v) => set({ grade: v === "any" ? undefined : v })} testID="admin-grade"
                options={GRADES.map((g) => ({ value: g, label: g === "any" ? "Any Form" : g === "unrated" ? "New, no history" : g }))} />
            </View>
            <View style={{ flex: 1 }}>
              <Select label="Sort" value={sort} onChange={(v) => set({ sort: v === "recent" ? undefined : v })} testID="admin-sort"
                options={PLAYER_SORTS.map((x) => ({ value: x.value, label: x.label }))} />
            </View>
          </View>
        )}
      </View>
    </View>
  );
  if (!list.data) return <View>{header}<ListSkeleton error={list.error} onRetry={() => list.refetch()} /></View>;
  const { rows, total, dups, blocked, standings } = list.data;
  const standingOf = new Map(standings.map((x) => [x.player_id, x]));
  const groups = [...new Set(dups.map((d) => d.group_name))].map((g) => dups.filter((d) => d.group_name === g));

  const row = (p: RowPlayer, i: number) => (
    <PlayerRow key={p.player_id} p={p} first={i === 0} now={now} blocked={blocked.has(p.player_id)} isKeep={keep === p.player_id} isRemove={remove === p.player_id}
      standing={standingOf.get(p.player_id)} onStanding={() => setStandingFor(p.player_id)}
      merging={!!(keep || remove)} onEdit={() => setEdit(p.player_id)} onKeep={() => setKeep(p.player_id)} onRemove={() => setRemove(p.player_id)} refresh={refresh} />
  );

  return (
    <View>
      {header}
      {edit && editQ.data && <FixPlayer key={edit} p={editQ.data} onClose={() => setEdit(null)} refresh={refresh} />}
      {standingFor && standingQ.data && (
        <StandingPanel key={standingFor} player={standingQ.data} row={standingOf.get(standingFor) ?? null}
          onClose={() => setStandingFor(null)} refresh={refresh} />
      )}
      {(keep || remove) && (
        <Card style={{ padding: 16, marginTop: 16, gap: 12, borderColor: c.goldLine }}>
          <T style={{ fontFamily: font.semibold, textTransform: "capitalize" }}>Merge duplicate accounts</T>
          <MergeSlot label="Keep" player={keepQ.data ?? null} onChange={() => setKeep(null)} />
          <MergeSlot label="Merge into it, then delete" player={removeQ.data ?? null} onChange={() => setRemove(null)} />
          {keepQ.data && removeQ.data ? (
            <View style={{ gap: 8, alignItems: "flex-start" }}>
              <Hint>
                {removeQ.data.full_name}&apos;s teams, matches, payments and history move to {keepQ.data.full_name}, then {removeQ.data.full_name}&apos;s account is deleted.
                This can&apos;t be undone.
              </Hint>
              <ConfirmButton title="Merge accounts" confirmLabel="Merge" question="Sure?" primary testID="admin-merge" run={async () => {
                const r = await A.adminMergePlayers(keepQ.data!.player_id, removeQ.data!.player_id);
                if (r.error) return r;
                const kept = keepQ.data!.player_id;
                setKeep(null); setRemove(null);
                Alert.alert("Merged", "Everything is now on this player.");
                set({ q: kept, filter: undefined });
                return r;
              }} />
            </View>
          ) : (
            <Hint>Pick the {keep ? "duplicate" : "account to keep"} from the list below.</Hint>
          )}
        </Card>
      )}

      {standingMode ? (
        <>
          <SectionTitle>Warned, held, banned or flagged</SectionTitle>
          {standings.length === 0 ? (
            <EmptyState title="Nobody here">Players with a warning, hold or ban in the last 12 months, or a flag, show up here.</EmptyState>
          ) : (
            <ListCard label="Standing">
              {standings.map((x, i) => (
                <View key={x.player_id} testID={`standing-${x.player_id}`} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <Avatar name={x.full_name} src={x.avatar_url} size={40} top />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 }}>
                      <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{x.full_name}</T>
                      <StandingChips row={x} />
                    </View>
                    {x.last_kind && x.last_at ? (
                      <T style={{ color: c.muted, fontSize: 14 }}>{`${EVENT[x.last_kind as StandingEvent["kind"]] ?? x.last_kind}, ${day(x.last_at)}: ${x.last_reason}`}</T>
                    ) : null}
                    {(x.flags ?? []).length > 0 && <T style={{ color: c.goldInk, fontSize: 12 }}>{`Flags: ${(x.flags ?? []).join(". ")}`}</T>}
                  </View>
                  <SmallButton title="Open" onPress={() => setStandingFor(x.player_id)} testID={`standing-open-${x.player_id}`} />
                </View>
              ))}
            </ListCard>
          )}
        </>
      ) : dupMode ? (
        <>
          <SectionTitle>Same name, maybe the same person</SectionTitle>
          {groups.length === 0 ? <EmptyState title="None found">Players with the same name show up here.</EmptyState> : (
            <View style={{ gap: 10 }}>
              {groups.map((g) => (
                <ListCard key={g[0].group_name}>
                  {g.map((d, i) => row({
                    player_id: d.player_id, full_name: d.full_name, avatar_url: null, phone: d.phone, phone_verified: d.login === "phone",
                    email: null, email_verified: false, status: d.login === "none" ? "not_registered" : "registered", teams: d.teams,
                    pay_grade: null, owes_paise: 0, last_active: null, rated: false,
                  }, i))}
                </ListCard>
              ))}
            </View>
          )}
        </>
      ) : rows.length === 0 ? (
        <View style={{ marginTop: 16 }}>
          <EmptyState title="No players found">{q ? "Try part of the name, or the last 4 digits of the number." : "Try another filter."}</EmptyState>
        </View>
      ) : (
        <>
          <ListCard label="Players" style={{ marginTop: 16 }}>{rows.map((p, i) => row({ ...p, rated: true }, i))}</ListCard>
          <Pager total={total} page={page} perPage={PER_PAGE} onPage={(n) => go("players", { ...params, s: undefined, page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </View>
  );
}

function PlayerRow({ p, first, now, blocked, isKeep, isRemove, merging, onEdit, onKeep, onRemove, refresh, standing, onStanding }: {
  p: RowPlayer; first: boolean; now: number; blocked: boolean; isKeep: boolean; isRemove: boolean; merging: boolean;
  onEdit: () => void; onKeep: () => void; onRemove: () => void; refresh: () => Promise<unknown>;
  standing?: StandingRow; onStanding: () => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const chip = STATUS_CHIP[p.status];
  const gone = p.status === "deleted";
  const showTools = open || merging;
  return (
    <View testID={`admin-player-${p.player_id}`} style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
      backgroundColor: isKeep || isRemove ? c.goldSoft : undefined }}>
      {/* As the website's player list (Under Lights): name, "Verified, teams", "number. Last seen"; what he owes and his Form on the right.
          Tap the row for the tools. */}
      <Pressable onPress={gone ? undefined : () => setOpen(!open)} accessibilityRole="button" accessibilityLabel={`Manage ${p.full_name}`}
        accessibilityState={{ expanded: showTools }} disabled={gone}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.75 : 1 })}>
        <Avatar name={p.full_name} src={p.avatar_url} size={44} top />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 16.5 }}>{p.full_name}</T>
          <T style={{ color: c.muted, fontSize: 14 }}>{`${chip.text}, ${p.teams || "No teams"}`}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 10 }}>
            <Contact value={p.phone} verified={p.phone_verified} empty="No number" />
            {p.email ? <Contact value={p.email} verified={p.email_verified} /> : null}
          </View>
          {p.rated && p.status !== "not_registered" ? <T style={{ color: c.muted, fontSize: 13 }}>{lastSeenText(p.last_active, now)}</T> : null}
          {(blocked || standing) && !gone ? (
            <View style={{ marginTop: 4, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {blocked && <Chip tone="red">Can&apos;t start teams</Chip>}
              {standing && <StandingChips row={standing} />}
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {p.owes_paise > 0 && <T style={{ color: c.owe, fontSize: 17, fontFamily: font.medium, fontVariant: ["tabular-nums"] }} accessibilityLabel={`Owes ${formatRupees(p.owes_paise)}`}>{formatRupees(p.owes_paise)}</T>}
          <GradeBadge grade={p.rated ? p.pay_grade : null} size={34} />
        </View>
      </Pressable>
      {!gone && (
        <View style={{ paddingLeft: 56 }}>
          {showTools && (
            <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <SmallButton title="Fix details" onPress={onEdit} />
              <SmallButton title="Warn, hold or ban" onPress={onStanding} testID={`standing-${p.player_id}-open`} />
              {!isRemove && <SmallButton title={isKeep ? "Keeping" : "Keep this one"} onPress={onKeep} />}
              {!isKeep && <SmallButton title={isRemove ? "Merging" : "Merge this one"} onPress={onRemove} />}
              <BlockButton id={p.player_id} blocked={blocked} refresh={refresh} />
              {p.status !== "deletion_pending" && (
                <ConfirmButton title="Delete account" confirmLabel="Delete" danger
                  question="Erases their details and login. If they owe money, it waits until that's settled."
                  run={async () => {
                    const r = await A.adminDeletePlayer(p.player_id, p.avatar_url);
                    await refresh();
                    if (!r.error) Alert.alert("Deleted.");
                    return r;
                  }} />
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function StandingChips({ row }: { row: StandingRow }) {
  return (
    <>
      {row.state === "banned" && <Chip tone="red">Banned</Chip>}
      {row.state === "held" && row.until && <Chip tone="gold">{`On hold until ${day(row.until)}`}</Chip>}
      {row.warnings > 0 && <Chip tone="neutral">{row.warnings === 1 ? "1 warning" : `${row.warnings} warnings`}</Chip>}
      {(row.flags ?? []).length > 0 && <Chip tone="gold">Flagged</Chip>}
    </>
  );
}

const WHAT = [
  { value: "warn", label: "Warning (nothing else changes)" },
  { value: "hold", label: "Hold for 14 days (can see and pay, nothing else)" },
  { value: "ban", label: "Ban (logged out, can't log in again)" },
] as const;

/**
 * Warn, hold for 14 days, ban, or lift (security round 3a; StandingPanel on the website). Only the admin; every step needs a
 * reason, is logged, and emails the player (by the daily run from the app). Appeals come by email; answer them with Lift.
 */
function StandingPanel({ player, row, onClose, refresh }: { player: FoundPlayer; row: StandingRow | null; onClose: () => void; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const state = row?.state ?? "ok";
  const history = useQuery({ queryKey: ["admin", "standing", player.player_id], queryFn: () => loadAdminStanding(player.player_id) });
  const [what, setWhat] = useState<"warn" | "hold" | "ban">("warn");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // The error shows in the panel (next to the reason), not in a dialog.
  const run = (kind: "warn" | "hold" | "ban" | "lift") => async (): Promise<{ error?: string }> => {
    setError(null);
    const r = await A.adminSetStanding(kind, player.player_id, reason);
    if (r.error) {
      setError(r.error);
      return {};
    }
    setReason("");
    setSaved(true);
    await Promise.all([refresh(), history.refetch()]);
    return {};
  };
  return (
    <Card style={{ padding: 16, marginTop: 16, gap: 12 }} testID="standing-panel">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Avatar name={player.full_name} src={player.avatar_url} size={30} />
          <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{player.full_name}</T>
          {row && <StandingChips row={row} />}
        </View>
        <Press onPress={onClose} accessibilityRole="button"><T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold }}>Close</T></Press>
      </View>
      {(row?.flags ?? []).length > 0 && <T style={{ color: c.goldInk, fontSize: 14 }}>{`Flags (nothing happens by itself): ${(row?.flags ?? []).join(". ")}.`}</T>}
      {saved && <T accessibilityRole="alert" style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14 }}>Saved. He'll be emailed.</T>}
      {state === "ok" ? (
        <View style={{ gap: 10 }}>
          <Select label="What" value={what} onChange={(v) => setWhat(v as typeof what)} options={WHAT.map((w) => ({ value: w.value, label: w.label }))} testID="standing-what" />
          <Field label="Reason (he sees this in the email)" value={reason} onChangeText={(t) => { setReason(t); setSaved(false); }} maxLength={LIMITS.reason}
            multiline numberOfLines={3} testID="standing-reason" />
          <Hint>A held or banned captain's treasurer takes over the team; with no treasurer, pick a captain in Teams. His dues stay as they are.</Hint>
          {error ? <T style={{ color: c.owe, fontSize: 14 }}>{error}</T> : null}
          <View style={{ flexDirection: "row" }}>
            <ConfirmButton title="Continue" confirmLabel="Yes, do it" question="He'll be emailed." primary danger={what === "ban"} run={run(what)} testID="standing-save" />
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Field label="Note (he sees this in the email)" value={reason} onChangeText={(t) => { setReason(t); setSaved(false); }} maxLength={LIMITS.reason}
            multiline numberOfLines={2} placeholder="e.g. Appeal by email accepted" testID="standing-reason" />
          {error ? <T style={{ color: c.owe, fontSize: 14 }}>{error}</T> : null}
          <View style={{ flexDirection: "row" }}>
            <ConfirmButton title={state === "banned" ? "Lift the ban" : "Lift the hold"} confirmLabel="Lift" primary
              question={state === "banned" ? "He can log in again." : "He can use everything again."} run={run("lift")} testID="standing-lift" />
          </View>
        </View>
      )}
      <View style={{ gap: 4 }}>
        <T style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold, textTransform: "capitalize" }}>History (kept 12 months)</T>
        {(history.data ?? []).length === 0 ? (
          <T style={{ color: c.muted, fontSize: 14 }}>{history.data ? "Nothing on record." : "Loading…"}</T>
        ) : (history.data ?? []).map((h, i) => (
          <T key={i} style={{ fontSize: 14 }} testID="standing-event">
            <T style={{ fontFamily: font.semibold, fontSize: 14 }}>{EVENT[h.kind]}</T>
            {`, ${day(h.created_at)}${h.kind === "hold" && h.until ? ` (until ${day(h.until)})` : ""}${h.by_name ? `, by ${h.by_name}` : ""}: `}
            <T style={{ color: c.muted, fontSize: 14 }}>{h.reason}</T>
          </T>
        ))}
      </View>
    </Card>
  );
}

function BlockButton({ id, blocked, refresh }: { id: string; blocked: boolean; refresh: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return (
    <SmallButton title={busy ? "Saving…" : blocked ? "Allow starting teams" : "Stop starting teams"} busy={busy} onPress={async () => {
      setBusy(true);
      const r = await A.adminSetCanCreateTeams(id, blocked);
      await refresh();
      setBusy(false);
      Alert.alert(r.error ? "Couldn't do that" : "Saved", r.error ?? (blocked ? "They can start teams again." : "They can't start new teams now."));
    }} />
  );
}

/** A masked phone or email with a small Verified tick. */
function Contact({ value, verified, empty }: { value: string | null; verified: boolean; empty?: string }) {
  const c = useColors();
  if (!value) return empty ? <T style={{ color: c.muted, fontSize: 14 }}>{empty}</T> : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <T style={{ color: c.muted, fontSize: 14, fontVariant: ["tabular-nums"] }}>{value}</T>
      {verified ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <CheckIcon size={12} color={c.pitch} />
          <T style={{ color: c.pitch, fontSize: 12, fontFamily: font.semibold }}>Verified</T>
        </View>
      ) : <T style={{ color: c.muted + "cc", fontSize: 12 }}>Not verified</T>}
    </View>
  );
}

function MergeSlot({ label, player, onChange }: { label: string; player: FoundPlayer | null; onChange: () => void }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 12 }}>
      <T style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold, textTransform: "capitalize" }}>{label}</T>
      {player ? (
        <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Avatar name={player.full_name} src={player.avatar_url} size={30} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{player.full_name}</T>
            <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>{player.login === "none" ? "Not verified" : "Verified"}{player.teams ? `. ${player.teams}` : ""}</T>
          </View>
          <Press onPress={onChange} accessibilityRole="button"><T style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold }}>Change</T></Press>
        </View>
      ) : <T style={{ marginTop: 4, color: c.muted, fontSize: 14 }}>Not picked yet</T>}
    </View>
  );
}

function FixPlayer({ p, onClose, refresh }: { p: FoundPlayer; onClose: () => void; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const [name, setName] = useState(p.full_name);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card style={{ padding: 16, marginTop: 16, gap: 12 }} testID="admin-fix-player">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T style={{ fontFamily: font.semibold, textTransform: "capitalize" }}>Fix player details</T>
        <Press onPress={onClose} accessibilityRole="button"><T style={{ color: c.muted, fontSize: 14, fontFamily: font.semibold }}>Close</T></Press>
      </View>
      <Field label="Name" value={name} onChangeText={setName} maxLength={LIMITS.playerName} />
      <View>
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={p.login === "none"}
          placeholder={p.phone ? `Now ${p.phone}. Type the right number` : "Mobile number"} />
        <Hint style={{ marginTop: 4 }}>
          {p.login === "none"
            ? "Fix a number the captain typed wrong. If the right number already has an account, merge the two instead."
            : "This player is verified, so only they can change their number."}
        </Hint>
      </View>
      <View>
        <Button title="Save" busyTitle="Saving…" busy={busy} onPress={async () => {
          setBusy(true);
          const r = await A.adminFixPlayer(p.player_id, name, p.login === "none" ? phone : "");
          setBusy(false);
          if (r.error) return Alert.alert("Couldn't save", r.error);
          await refresh();
          Alert.alert("Saved.");
          onClose();
        }} />
      </View>
    </Card>
  );
}

const TEAM_FILTERS = [
  { value: "active", label: "Active" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

/** Admin Teams (src/app/admin/teams/page.tsx): figures per team, and Fix (rename, captain, add/remove a player, delete). */
export function Teams({ params, go }: { params: Record<string, string | undefined>; go: Go }) {
  const filter = TEAM_FILTERS.some((f) => f.value === params.filter) ? params.filter! : "active";
  const q = params.q ?? "";
  const openId = params.team;
  const [now] = useState(() => Date.now());
  const teams = useQuery({ queryKey: ["admin", "teams", openId && !q ? "all" : filter, q], queryFn: () => loadAdminTeams({ filter: openId && !q ? "all" : filter, q }) });
  const set = (change: Record<string, string | undefined>) => go("teams", { filter: filter === "active" ? undefined : filter, q: q || undefined, team: openId, ...change });
  const header = (
    <View style={{ gap: 12 }}>
      <SearchBox value={q} placeholder="Search teams by name" onSearch={(v) => set({ q: v || undefined })} />
      <FilterPills label="Teams" options={TEAM_FILTERS} active={filter} onChange={(v) => set({ filter: v === "active" ? undefined : v, team: undefined })} />
    </View>
  );
  if (!teams.data) return <View>{header}<ListSkeleton error={teams.error} onRetry={() => teams.refetch()} /></View>;
  // A team opened from "Needs attention" shows even if it's under another filter.
  const shown = openId && !q && filter !== "all"
    ? teams.data.filter((t) => t.team_id === openId || (filter === "closed") === (t.closed_at !== null))
    : teams.data;
  return (
    <View>
      {header}
      {shown.length === 0 ? (
        <View style={{ marginTop: 16 }}><EmptyState title={q ? "No teams found" : filter === "closed" ? "No closed teams" : "No teams yet"} /></View>
      ) : (
        <View style={{ marginTop: 16, gap: 12 }}>
          {shown.map((t) => (
            <TeamCard key={t.team_id} t={t} now={now} open={openId === t.team_id} go={go}
              onToggle={() => set({ team: openId === t.team_id ? undefined : t.team_id })} refresh={() => teams.refetch()} />
          ))}
        </View>
      )}
    </View>
  );
}

function TeamCard({ t, now, open, onToggle, go, refresh }: { t: AdminTeamRow; now: number; open: boolean; onToggle: () => void; go: Go; refresh: () => Promise<unknown> }) {
  const c = useColors();
  return (
    <Card style={{ padding: 16 }} testID={`admin-team-${t.team_id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <TeamBadge name={t.name} logoUrl={t.logo_url} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{t.name}</T>
          <T numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>Captain {t.captain_name}{t.treasurer_name ? `, treasurer ${t.treasurer_name}` : ""}</T>
        </View>
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          {t.closed_at && <Chip>Closed</Chip>}
          {!t.captain_can_login && !t.closed_at && <Chip tone="red">Captain can&apos;t log in</Chip>}
          {t.captain_standing && !t.closed_at && <Chip tone="red">Needs a captain</Chip>}
          {t.in_review > 0 && <Chip tone="gold">{t.in_review} In Review</Chip>}
        </View>
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", gap: 6 }}>
        <Fig label="Players" value={String(t.players)} sub={t.unregistered ? `${t.unregistered} not verified` : undefined} />
        <Fig label="Matches" value={String(t.finalized)} sub={t.drafts ? `${t.drafts} draft${t.drafts === 1 ? "" : "s"}` : undefined} />
        <Fig label="Costs" value={formatRupees(t.costs_paise)} />
        <Fig label="Owed" value={formatRupees(t.outstanding_paise)} owe={t.outstanding_paise > 0} />
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <SmallButton title="Open team" onPress={() => router.push(`/team/${t.team_id}`)} />
        <SmallButton title="Payments" onPress={() => router.push(`/team/${t.team_id}/payments`)} />
        <SmallButton title="Matches" onPress={() => go("matches", { team: t.team_id })} />
        <SmallButton title="Activity" onPress={() => go("activity", { team: t.team_id })} />
        <SmallButton title={open ? "Close" : "Fix"} primary={open} onPress={onToggle} testID={`admin-fix-${t.team_id}`} />
      </View>
      <T style={{ marginTop: 8, color: c.muted, fontSize: 12 }}>Since {shortDate(t.created_at.slice(0, 10))}. Last activity {ago(t.last_activity, now).toLowerCase()}.</T>
      {open && <FixTeam t={t} refresh={refresh} />}
    </Card>
  );
}

function FixTeam({ t, refresh }: { t: AdminTeamRow; refresh: () => Promise<unknown> }) {
  const c = useColors();
  const roster = useQuery({ queryKey: ["admin", "roster", t.team_id], queryFn: async () => (await loadAdminRoster(t.team_id)).filter((r) => r.member_status === "active") });
  const [name, setName] = useState(t.name);
  const [captain, setCaptain] = useState(t.captain_id);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [gone, setGone] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const players = roster.data ?? [];
  const all = () => Promise.all([refresh(), roster.refetch()]);
  async function run(key: string, f: () => Promise<A.Result>, done: string) {
    setBusy(key);
    const r = await f();
    setBusy(null);
    if (r.error) return Alert.alert("Couldn't do that", r.error), false;
    await all();
    Alert.alert(done);
    return true;
  }
  const label = (s: string) => <T style={{ fontSize: 13, fontFamily: font.semibold, color: c.muted, textTransform: "capitalize" }}>{s}</T>;
  const block = { gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, marginTop: 16 } as const;
  return (
    <View testID="admin-fix-team">
      <View style={block}>
        {label("Team name")}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={{ flex: 1 }}><Field label="Team name" placeholderOnly value={name} onChangeText={setName} maxLength={LIMITS.teamName} /></View>
          <SmallButton title="Save" busy={busy === "name"} onPress={() => run("name", () => A.adminRenameTeam(t.team_id, name), "Team renamed.")} />
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 16 }}>
        <Select label="Captain" value={captain} onChange={setCaptain}
          options={players.map((r) => ({ value: r.player_id, label: `${r.full_name}${r.verified ? "" : " (not verified)"}` }))} />
        <View style={{ alignItems: "flex-start" }}>
          <SmallButton title="Change" busy={busy === "cap"} onPress={() => run("cap", () => A.adminSetCaptain(t.team_id, captain), "Captain changed.")} />
        </View>
        <Hint>For when the captain has left or lost access. The old captain stays in the team.</Hint>
      </View>
      {!t.closed_at && (
        <View style={block}>
          {label("Add a player")}
          <Field label="Name" placeholderOnly value={newName} onChangeText={setNewName} maxLength={LIMITS.playerName} />
          <Field label="Mobile number" placeholderOnly value={newPhone} onChangeText={setNewPhone} keyboardType="phone-pad" />
          <View style={{ alignItems: "flex-start" }}>
            <SmallButton title={busy === "add" ? "Adding…" : `Add to ${t.name}`} busy={busy === "add"} onPress={async () => {
              if (await run("add", () => A.addPlayer(t.team_id, newName, newPhone), "Player added.")) { setNewName(""); setNewPhone(""); }
            }} />
          </View>
          <Hint>Shows in the team&apos;s Activity as added by the admin. New players get the WhatsApp invite.</Hint>
        </View>
      )}
      <View style={block}>
        <Select label="Remove a player" placeholder="Pick a player" value={gone} onChange={setGone}
          options={players.filter((r) => r.player_id !== t.captain_id).map((r) => ({ value: r.player_id, label: r.full_name }))} />
        <View style={{ alignItems: "flex-start" }}>
          <ConfirmButton title="Remove from team" confirmLabel="Remove" question="Remove them from this team?" danger run={async () => {
            if (!gone) return { error: "Pick a player." };
            const r = await A.removePlayer(t.team_id, gone);
            if (!r.error) { setGone(""); await all(); Alert.alert("Player removed."); }
            return r;
          }} />
        </View>
        <Hint>Anything they owe stays with the team, the same as when the captain removes someone.</Hint>
      </View>
      <View style={block}>
        {label("Delete team")}
        <Hint>
          Removes the team with all its matches and payments, for test or mistaken teams. Players&apos; Form is recalculated without it.
          Can&apos;t be undone.
        </Hint>
        <View style={{ alignItems: "flex-start" }}>
          <ConfirmButton title="Delete this team" confirmLabel="Delete for good" question={`Delete ${t.name}?`} danger run={async () => {
            const r = await A.deleteTeam(t.team_id);
            if (!r.error) { await refresh(); Alert.alert("Team deleted."); }
            return r;
          }} />
        </View>
      </View>
    </View>
  );
}

function Fig({ label, value, sub, owe }: { label: string; value: string; sub?: string; owe?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, borderRadius: 12, backgroundColor: c.wash, paddingHorizontal: 4, paddingVertical: 6, alignItems: "center" }}>
      <T style={{ fontSize: 11, fontFamily: font.semibold, color: c.muted, textTransform: "capitalize" }}>{label}</T>
      <T numberOfLines={1} style={{ fontSize: 14, fontFamily: font.semibold, color: owe ? c.owe : c.ink, fontVariant: ["tabular-nums"] }}>{value}</T>
      {sub ? <T style={{ fontSize: 11, color: c.muted }}>{sub}</T> : null}
    </View>
  );
}
