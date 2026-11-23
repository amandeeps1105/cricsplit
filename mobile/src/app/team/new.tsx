import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Body, Button, Card, ErrorText, Field, Hint, Screen } from "@/components/ui";
import { Loading, TopBar } from "@/components/kit";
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
  if (!access.data) return <Loading error={access.error} onRetry={() => access.refetch()} />;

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
    <View style={{ flex: 1 }}>
      <TopBar back eyebrow="New team" title="Start a team" />
      <Screen testID="new-team-screen">
        {!access.data.canCreateTeam ? (
          <Card>
            {access.data.teamsOpen && access.data.teamsBlocked ? (
              <>
                <Body style={{ fontFamily: font.bold }}>You can't start new teams</Body>
                <Hint>The admin has turned this off for your account. Your teams and matches work as before.</Hint>
              </>
            ) : (
              <>
                <Body style={{ fontFamily: font.bold }}>New teams are paused for now</Body>
                <Hint>CricSplit is being tested with one team before it opens to everyone. Starting a team opens soon.</Hint>
              </>
            )}
            <Button variant="ghost" title="Back" onPress={() => router.back()} />
          </Card>
        ) : (
          <>
            <Hint>You'll be the captain. Next, you'll add your squad by mobile number.</Hint>
            <Card>
              <Field label="Team name" value={name} onChangeText={setName} placeholder="Office XI" maxLength={60} autoFocus testID="team-name" />
              <ErrorText>{error}</ErrorText>
              <Button title="Create team" busyTitle="Creating…" busy={busy} disabled={!name.trim()} onPress={create} testID="create-team" />
            </Card>
          </>
        )}
      </Screen>
    </View>
  );
}
