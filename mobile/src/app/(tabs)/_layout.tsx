import { Tabs } from "expo-router";
import { Icon, type IconName } from "@/components/kit";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** The tab bar, as on the website: Home, Teams, Profile. (Payments joins in slice 4.) */
export default function TabsLayout() {
  const c = useColors();
  const icon = (name: IconName, active: IconName) =>
    function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
      return <Icon name={focused ? active : name} size={23} color={typeof color === "string" ? color : undefined} />;
    };
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: c.ink,
      tabBarInactiveTintColor: c.faint,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, minHeight: 60 },
      tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
      sceneStyle: { backgroundColor: c.chalk },
    }}>
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: icon("home-outline", "home"), tabBarButtonTestID: "tab-home" }} />
      <Tabs.Screen name="teams" options={{ title: "Teams", tabBarIcon: icon("people-outline", "people"), tabBarButtonTestID: "tab-teams" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("person-outline", "person"), tabBarButtonTestID: "tab-profile" }} />
    </Tabs>
  );
}
