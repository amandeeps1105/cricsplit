import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Overview } from "@/components/admin/Overview";
import { Players, Teams } from "@/components/admin/People";
import { Activity, Announcements, Logins, Matches, Messages } from "@/components/admin/Logs";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, HeroHeader, Hint, ListSkeleton, Loading, PavilionScreen, T } from "@/components/pavilion";
import { loadAdminCheck, loadAdminOverview } from "@/lib/data";
import { queryClient } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "players", label: "Players" },
  { id: "teams", label: "Teams" },
  { id: "matches", label: "Matches" },
  { id: "activity", label: "Activity" },
  { id: "messages", label: "Messages" },
  { id: "logins", label: "Login changes" },
  { id: "announcements", label: "Announcements" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];
// The filters a section keeps in the address (the website's ?filter=&q=…); moving section clears them.
const FILTER_KEYS = ["filter", "grade", "q", "page", "team", "status"] as const;

const time = (iso: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/**
 * Admin (src/app/admin/layout.tsx): admins only, only within 30 minutes of a fresh WhatsApp code, and only
 * after this login's email code (security round, group 2). The database checks all three again for every read and change.
 */
export default function Admin() {
  const c = useColors();
  const params = useLocalSearchParams<Record<string, string>>();
  const section: Section = SECTIONS.some((s) => s.id === params.s) ? (params.s as Section) : "overview";
  const check = useQuery({ queryKey: ["admin", "check"], queryFn: loadAdminCheck });
  const fresh = Boolean(check.data?.fresh_until);
  const open = fresh && check.data?.email_ok === true;
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: loadAdminOverview, enabled: open && section === "overview" });

  if (check.data && !check.data.admin) return <Redirect href="/profile" />;
  if (!check.data) return <Loading error={check.error} onRetry={() => check.refetch()} back title="Admin" hero={false} rows={5} />;

  const go = (s: string, extra: Record<string, string | undefined> = {}) => {
    const clear = Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined]));
    router.setParams({ ...clear, ...extra, s: s === "overview" ? undefined : s });
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  return (
    <PavilionScreen tabBar="profile" skyHeight={open ? 230 : 190} onRefresh={refresh} testID="admin">
      <HeroHeader back tall={false} title="Admin" bell={<HeaderBell />} />
      <View style={{ marginTop: -16, paddingHorizontal: 16 }}>
        <Hint style={{ color: c.ink, opacity: 0.7, fontSize: 14 }}>
          {open ? `Every player, team and match on CricSplit. Unlocked until ${time(check.data.fresh_until!)}.` : "Locked. Confirm it's you to open it."}
        </Hint>
        {open ? <AdminNav active={section} onChange={(s) => go(s)} /> : <View style={{ height: 16 }} />}
      </View>
      <Body style={{ paddingTop: 20 }}>
        {!open && fresh ? (
          <EmailCodeCheck email={check.data.email ?? null} title="One more step: your email"
            intro="Each new admin login also needs a code sent to your email, so a lost phone alone can't open the admin pages."
            onDone={async () => { await check.refetch(); }} />
        ) : !open ? (
          <View style={{ gap: 12 }}>
            <ConfirmItsYou phone={check.data.login_phone ?? null} title="Confirm it's you" codeLabel="Enter the code we just sent to open the admin pages"
              onConfirmed={() => check.refetch()} />
            <T style={{ paddingHorizontal: 4, fontSize: 12, color: c.muted }}>
              The admin pages can see every team, so they ask for a fresh code. It lasts 30 minutes.
            </T>
          </View>
        ) : section === "overview" ? (
          overview.data ? <Overview data={overview.data} go={go} refresh={refresh} /> : <ListSkeleton error={overview.error} onRetry={() => overview.refetch()} rows={6} />
        ) : section === "players" ? <Players key={JSON.stringify(params)} params={params} go={go} />
          : section === "teams" ? <Teams params={params} go={go} />
          : section === "matches" ? <Matches params={params} go={go} />
          : section === "activity" ? <Activity params={params} go={go} />
          : section === "messages" ? <Messages params={params} go={go} />
          : section === "logins" ? <Logins />
          : <Announcements />}
      </Body>
    </PavilionScreen>
  );
}

/** Section tabs under the admin header; scroll sideways (src/app/admin/AdminNav.tsx). */
function AdminNav({ active, onChange }: { active: Section; onChange: (s: Section) => void }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Admin sections" style={{ marginHorizontal: -16, marginTop: 12 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 6 }}>
      {SECTIONS.map((s) => {
        const on = s.id === active;
        return (
          <Pressable key={s.id} onPress={() => onChange(s.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`admin-nav-${s.id}`}
            style={{ minHeight: 40, justifyContent: "center", borderRadius: 999, paddingHorizontal: 16,
              backgroundColor: on ? c.cta : c.card + "cc", borderWidth: on ? 0 : 1, borderColor: c.card + "e6" }}>
            <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{s.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
