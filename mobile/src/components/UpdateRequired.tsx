import { Linking, View } from "react-native";
import { Body, Button, Card, Screen, Title } from "@/components/ui";
import { CONFIG } from "@/lib/config";
import { openSite } from "@/lib/links";
import { useAppSession } from "@/lib/session";

/** This app is older than the oldest allowed version: nothing else works until it's updated. */
export function UpdateRequired() {
  const { version } = useAppSession();
  return (
    <Screen testID="update-required">
      <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
        <Title>Please update CricSplit</Title>
        <Card>
          <Body>{version.message ?? "This version of the app is too old to use. Update it to keep using CricSplit."}</Body>
          <Body muted>You have version {CONFIG.version}.</Body>
          <Button title="Update the app"
            onPress={() => (version.url ? Linking.openURL(version.url) : openSite("/"))} />
        </Card>
      </View>
    </Screen>
  );
}
