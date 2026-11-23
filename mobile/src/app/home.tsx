import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { firstName } from "@shared/profile";
import { Body, Button, Card, Eyebrow, GradeBadge, Hint, styles, Title } from "@/components/ui";
import { openSite } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Slice 1's Home: hello, your Form, and the website for everything else. (The real Home comes in slice 2.) */
export default function Home() {
  const { me, refresh, signOut } = useAppSession();
  const c = useColors();
  const [refreshing, setRefreshing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const name = firstName(me?.fullName) || "there";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.chalk }} edges={["left", "right", "bottom"]} testID="home-screen">
      <ScrollView contentContainerStyle={styles.screen}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          await refresh().finally(() => setRefreshing(false));
        }} />}>
        <View style={{ gap: 6, marginTop: 24 }}>
          <Eyebrow>Home</Eyebrow>
          <Title>Hi {name}</Title>
        </View>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <GradeBadge grade={me?.grade ?? null} />
            <View style={{ flex: 1 }}>
              <Body style={{ fontFamily: font.bold }}>Your Form</Body>
              <Hint>{me?.grade ? "How reliably you pay your match costs." : "New, no history yet. It shows after your first match."}</Hint>
            </View>
          </View>
        </Card>
        <Card>
          <Body>More of CricSplit is coming to the app; use cricsplit.com for everything else.</Body>
          <Button title="Open the website" onPress={() => openSite("/dashboard")} testID="open-website" />
        </Card>
        <Button variant="ghost" title="Log out" busyTitle="Logging out…" busy={leaving} testID="log-out"
          onPress={async () => {
            setLeaving(true);
            await signOut().finally(() => setLeaving(false));
          }} />
      </ScrollView>
    </SafeAreaView>
  );
}
