import { Linking, View } from "react-native";
import { Button, Card, FormScreen, HeroHeader, T } from "./pavilion";
import { CONFIG } from "@/lib/config";
import { openSite } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";

/** This app is older than the oldest allowed version: nothing else works until it's updated. */
export function UpdateRequired() {
  const c = useColors();
  const { version } = useAppSession();
  return (
    <FormScreen testID="update-required">
      <HeroHeader eyebrow="New version" title="Please update CricSplit" tall={false} />
      <View style={{ paddingHorizontal: 16 }}>
        <Card style={{ padding: 20, gap: 14 }}>
          <T>{version.message ?? "This version of the app is too old to use. Update it to keep using CricSplit."}</T>
          <T style={{ color: c.muted, fontSize: 14 }}>You have version {CONFIG.version}.</T>
          <Button title="Update the app" onPress={() => (version.url ? Linking.openURL(version.url) : openSite("/"))} />
        </Card>
      </View>
    </FormScreen>
  );
}
