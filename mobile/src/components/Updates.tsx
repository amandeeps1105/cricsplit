import { router } from "expo-router";
import { View } from "react-native";
import { BackSky, GlassTabs, GroundHead, PhotoTitle } from "@/components/ground";
import { PavilionScreen } from "@/components/pavilion";

type Tab = "notifications" | "activity";

/**
 * "Updates" (website UpdatesFrame): Notifications and Activity as two tabs. Each is its own screen and loads only its own list; a tab
 * swaps the screen in place, so Back still goes to the screen before Updates.
 */
export function UpdatesFrame({ tab, action, onRefresh, testID, children }: {
  tab: Tab; action?: React.ReactNode; onRefresh?: () => Promise<unknown>; testID?: string; children: React.ReactNode;
}) {
  return (
    <PavilionScreen testID={testID} onRefresh={onRefresh} tabBar="none" skyHeight={0}>
      <GroundHead start={<BackSky fallback="/home" />} actions={action} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}><PhotoTitle>Updates</PhotoTitle></View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <GlassTabs value={tab} style={{ marginBottom: 16 }}
          items={[{ id: "notifications", label: "Notifications", testID: "tab-notifications" }, { id: "activity", label: "Activity", testID: "tab-activity" }]}
          onChange={(id) => { if (id !== tab) router.replace(`/${id}`); }} />
        {children}
      </View>
    </PavilionScreen>
  );
}
