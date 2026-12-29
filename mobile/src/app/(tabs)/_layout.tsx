import { Tabs } from "expo-router";
import { useQuickActionRouting } from "expo-quick-actions/router";
import { TabBar } from "@/components/TabBar";
import { useColors } from "@/theme/colors";

/** The tab bar, as on the website: Home, Teams, +, Payments, Profile (floating, see TabBar). */
export default function TabsLayout() {
  const c = useColors();
  // The app icon's long-press menu (Pay, New match, Collect) opens its screen; set in TabBar.
  useQuickActionRouting();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.chalk }, animation: "fade" }}>
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="teams" options={{ title: "Teams" }} />
      <Tabs.Screen name="payments" options={{ title: "Payments" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
