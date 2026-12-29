import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Overview, Switches } from "@/components/admin/Overview";
import { Players, Teams } from "@/components/admin/People";
import { Activity, Announcements, Logins, Matches, Messages } from "@/components/admin/Logs";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { HeaderBell } from "@/components/HeaderBell";
import { ListSkeleton, Loading, PavilionScreen, T } from "@/components/pavilion";
import { BackSky, Board, Ground, GroundHead, GroundSheet, PhotoLabel, PhotoLine, PhotoTitle } from "@/components/ground";
import { formatRupees } from "@shared/money/split";
import { loadAdminCheck, loadAdminOverview } from "@/lib/data";
import { queryClient } from "@/lib/query";
import { useColors } from "@/theme/colors";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "switches", label: "App Switches" },
  { id: "players", label: "Players" },
  { id: "teams", label: "Teams" },
  { id: "matches", label: "Matches" },
  { id: "activity", label: "Activity" },
  { id: "messages", label: "WhatsApp Messages" },
  { id: "logins", label: "Login Changes" },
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
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: loadAdminOverview, enabled: open && (section === "overview" || section === "switches") });

  if (check.data && !check.data.admin) return <Redirect href="/profile" />;
  if (!check.data) return <Loading error={check.error} onRetry={() => check.refetch()} back title="Admin" hero={false} rows={5} />;

  const go = (s: string, extra: Record<string, string | undefined> = {}) => {
    const clear = Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined]));
    router.setParams({ ...clear, ...extra, s: s === "overview" ? undefined : s });
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const o = overview.data?.o;
  const home = open && section === "overview";
  const title = SECTIONS.find((x) => x.id === section)?.label ?? "Admin";
  const content = !open && fresh ? (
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
  ) : section === "switches" ? (
    overview.data ? <Switches data={overview.data} refresh={refresh} /> : <ListSkeleton error={overview.error} onRetry={() => overview.refetch()} rows={6} />
  ) : section === "players" ? <Players key={JSON.stringify(params)} params={params} go={go} />
    : section === "teams" ? <Teams params={params} go={go} />
    : section === "matches" ? <Matches params={params} go={go} />
    : section === "activity" ? <Activity params={params} go={go} />
    : section === "messages" ? <Messages params={params} go={go} />
    : section === "logins" ? <Logins />
    : <Announcements />;

  // As the website (Under Lights): the Admin home on the aerial photo with the board; every other section a plain page whose
  // back arrow returns to the Admin home.
  if (home) {
    return (
      <PavilionScreen tabBar="profile" skyHeight={0} onRefresh={refresh} testID="admin">
        <Ground photo="aerial" height={153.85} room={81} bright top={
          <View>
            <GroundHead back backTo="/profile" bell={<HeaderBell />} space={[64, 148]}>
              <View style={{ paddingTop: 14 }}>
                <PhotoLine>{`Unlocked until ${time(check.data.fresh_until!)}`}</PhotoLine>
                <PhotoTitle>Admin</PhotoTitle>
              </View>
            </GroundHead>
            {o ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                <Board facts={[
                  { label: "Active This Week", value: `${o.active_players_7d} of ${o.players_registered}`, onPress: () => go("players", { filter: "registered" }) },
                  { label: "Still Owed", value: formatRupees(o.outstanding_paise), onPress: () => go("players", { filter: "owes" }) },
                  { label: "In Review", value: o.in_review > 0 ? String(o.in_review) : "None" },
                ]} />
              </View>
            ) : null}
          </View>
        }>
          <GroundSheet>{content}</GroundSheet>
        </Ground>
      </PavilionScreen>
    );
  }
  return (
    <PavilionScreen tabBar="profile" skyHeight={0} onRefresh={refresh} testID="admin">
      <GroundHead back={open} backTo="/profile" start={open ? <BackSky onPress={() => go("overview")} /> : undefined} bell={<HeaderBell />} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}>
          <PhotoLabel>{open ? "Admin" : "Locked"}</PhotoLabel>
          <PhotoTitle>{open ? title : "Admin"}</PhotoTitle>
        </View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 140 }}>{content}</View>
    </PavilionScreen>
  );
}

