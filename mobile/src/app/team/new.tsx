import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { HINTS, LIMITS } from "@shared/text-rules";
import { Body, Button, Card, ErrorText, Field, HeroHeader, Hint, Loading, PavilionScreen, T } from "@/components/pavilion";
import { createTeam } from "@/lib/actions";
import { loadAccess } from "@/lib/data";
import { keys, queryClient } from "@/lib/query";
import { font } from "@/theme/fonts";

/** Start a team (src/app/teams/new/page.tsx): you'll be the captain. The database checks the admin switches. */
export default function NewTeam() {
  const access = useQuery({ queryKey: keys.access, queryFn: loadAccess });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!access.data) return <Loading error={access.error} onRetry={() => access.refetch()} back hero={false} rows={3} />;

  async function create() {
    setBusy(true);
    setError(null);
    const r = await createTeam(name);
    if ("error" in r) {
      setBusy(false);
      setError(r.error);
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.teams }),
      queryClient.invalidateQueries({ queryKey: keys.home }),
    ]);
    router.replace(`/team/${r.teamId}/squad?new=1`);
  }

  return (
    <PavilionScreen tabBar={false} testID="new-team-screen">
      <HeroHeader bell={<HeaderBell />} back eyebrow="New team" title="Start a team" tall={false} />
      <Body style={{ gap: 14 }}>
        {!access.data.canCreateTeam ? (
          <Card style={{ padding: 18, gap: 14 }}>
            {access.data.teamsOpen && access.data.teamsBlocked ? (
              <>
                <T style={{ fontFamily: font.semibold, fontSize: 17 }}>You can't start new teams</T>
                <Hint>The admin has turned this off for your account. Your teams and matches work as before.</Hint>
              </>
            ) : (
              <>
                <T style={{ fontFamily: font.semibold, fontSize: 17 }}>New teams are paused for now</T>
                <Hint>CricSplit is being tested with one team before it opens to everyone. Starting a team opens soon.</Hint>
              </>
            )}
            <Button variant="ghost" title="Back" onPress={() => router.back()} />
          </Card>
        ) : (
          <>
            <Hint>You'll be the captain. Next, you'll add your squad by mobile number.</Hint>
            <Card style={{ padding: 18, gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Field label="Team name" value={name} onChangeText={setName} placeholder="Office XI" maxLength={LIMITS.teamName} autoFocus testID="team-name" />
                <Hint>{HINTS.teamName}</Hint>
              </View>
              <ErrorText>{error}</ErrorText>
              <Button title="Create team" busyTitle="Creating…" busy={busy} disabled={!name.trim()} onPress={create} testID="create-team" />
            </Card>
          </>
        )}
      </Body>
    </PavilionScreen>
  );
}
