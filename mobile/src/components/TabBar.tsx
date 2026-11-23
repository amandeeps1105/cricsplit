import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { loadManagesTeam } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { HomeIcon, PeopleIcon, PlusIcon, UserIcon, WalletIcon } from "./icons";

/**
 * The website's floating tab bar (src/components/TabBar.tsx): Home, Teams, the round
 * "+" for a new match, Payments, Profile. Payments and "+" open the website until
 * slices 3 and 4 bring them into the app.
 */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  return (
    <FloatingBar current={state.routes[state.index]?.name}
      go={(name) => { const r = state.routes.find((x) => x.name === name); if (r) navigateToTab(r.key); }} />
  );
}

export type TabName = "home" | "teams" | "profile";

/** The same bar on screens outside the tabs (a team, a match...), as on the website. */
export function StackTabBar({ current }: { current?: TabName }) {
  return <FloatingBar current={current} go={(name) => router.navigate(`/${name as TabName}`)} />;
}

function FloatingBar({ current, go }: { current?: string; go: (name: string) => void }) {
  const c = useColors();
  // The round "+" only for captains and treasurers (as on the website).
  const { data: manages } = useQuery({ queryKey: keys.managesTeam, queryFn: loadManagesTeam, staleTime: 60_000 });
  const insets = useSafeAreaInsets();
  const tab = (name: string, label: string, Icon: typeof HomeIcon) => {
    const on = current === name;
    return (
      <Pressable key={name} onPress={() => go(name)} accessibilityRole="tab" accessibilityState={{ selected: on }}
        accessibilityLabel={label} testID={`tab-${name}`} style={styles.item}>
        <Icon size={23} color={on ? c.ink : c.muted} strokeWidth={on ? 2 : 1.8} />
        <Text style={{ color: on ? c.ink : c.muted, fontFamily: on ? font.semibold : font.medium, fontSize: 11.5 }}>{label}</Text>
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.ink : "transparent" }} />
      </Pressable>
    );
  };
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 10 }}>
      <View style={[styles.bar, { backgroundColor: c.dark ? "rgba(16,21,28,0.92)" : "rgba(255,255,255,0.92)", borderColor: c.dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.9)" }]}>
        {tab("home", "Home", HomeIcon)}
        {tab("teams", "Teams", PeopleIcon)}
        {manages ? (
          <Pressable onPress={() => router.push("/new")} accessibilityRole="button" accessibilityLabel="New match" testID="tab-new"
            style={({ pressed }) => [styles.plus, { backgroundColor: c.cta, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            <PlusIcon size={26} color={c.ctaInk} strokeWidth={2.2} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => openSite("/payments")} accessibilityRole="button" accessibilityLabel="Payments" testID="tab-payments" style={styles.item}>
          <WalletIcon size={23} color={c.muted} />
          <Text style={{ color: c.muted, fontFamily: font.medium, fontSize: 11.5 }}>Payments</Text>
          <View style={{ width: 4, height: 4 }} />
        </Pressable>
        {tab("profile", "Profile", UserIcon)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", borderRadius: 30, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 6,
    shadowColor: "#101828", shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  item: { flex: 1, alignItems: "center", gap: 3, minHeight: 52, justifyContent: "center" },
  plus: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center",
    shadowColor: "#0b0f14", shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
});
