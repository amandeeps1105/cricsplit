import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { otherLoginsLabel, type LoginRow } from "@shared/login";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, Button, Card, HeroHeader, ErrorText, Hint, ListCard, Loading, Note, PavilionScreen, T } from "@/components/pavilion";
import { logOutOthers } from "@/lib/actions";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function loadLogins(): Promise<LoginRow[]> {
  const { data, error } = await supabase.rpc("my_logins");
  if (error) throw error;
  return (data ?? []) as LoginRow[];
}

/**
 * Where you're logged in (src/app/profile/logins/page.tsx; security round, group 2): one app and one
 * browser at a time, and, when there is another login, a button that ends it. This phone stays logged in.
 */
export default function Logins() {
  const c = useColors();
  const q = useQuery({ queryKey: ["my-logins"], queryFn: loadLogins });
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={2} />;

  const logins = q.data;
  const others = logins.filter((l) => !l.this_one);
  const { button, what } = otherLoginsLabel(others);

  async function go() {
    setBusy(true);
    setError(null);
    const r = await logOutOthers();
    setBusy(false);
    if (r.error) return setError(r.error);
    setSure(false);
    setDone(true);
    await q.refetch();
  }

  return (
    <PavilionScreen tabBar="profile" testID="logins-screen" onRefresh={() => q.refetch()}>
      <HeroHeader back bell={<HeaderBell />} eyebrow="Your account" title="Your logins" />
      {/* The list lifts over the sky, as on the website (owner, 17 Dec). */}
      <Body style={{ gap: 16, marginTop: -80 }}>
        <ListCard label="Your logins">
          {logins.map((l, i) => (
            <View key={i} style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }} testID="login-row">
              <T style={{ fontFamily: font.semibold }}>
                {`${l.kind === "app" ? "App" : l.kind === "web" ? "Browser" : "Login"}: ${l.label}`}
                {l.this_one ? <T style={{ color: c.muted }}> (this one)</T> : null}
              </T>
              <T style={{ color: c.muted, fontSize: 14, marginTop: 2 }}>
                {`Logged in ${when.format(new Date(l.created_at))}. Last used ${when.format(new Date(l.last_active_at))}.`}
              </T>
            </View>
          ))}
          {logins.length === 0 && <T style={{ padding: 16, color: c.muted, fontSize: 14 }}>No logins found.</T>}
        </ListCard>
        <Hint>
          You can be logged in on one phone app and one browser at a time. Logging in somewhere new logs out the older one of the same kind,
          and we let you know about every new login by email and in Notifications.
        </Hint>
        {done && <Note tone="green" role="status">Done. You're still logged in here.</Note>}
        {others.length > 0 && (
          <Card style={{ padding: 16, gap: 12 }} testID="log-out-others">
            <T style={{ fontFamily: font.bold }}>{button}</T>
            <Hint>{`Ends ${what}. You stay logged in here. Use it if you see a login you don't recognise, or a phone is lost, then email us.`}</Hint>
            <ErrorText>{error}</ErrorText>
            {!sure ? (
              <Button variant="ghost" title={button} onPress={() => { setSure(true); setDone(false); }} testID="log-out-others-ask" />
            ) : (
              <View style={{ gap: 8 }}>
                <Button title={busy ? "Logging out…" : `Yes, ${button.charAt(0).toLowerCase()}${button.slice(1)}`} busy={busy} onPress={() => void go()}
                  testID="log-out-others-yes" />
                <Button variant="ghost" title="Cancel" disabled={busy} onPress={() => setSure(false)} />
              </View>
            )}
          </Card>
        )}
      </Body>
    </PavilionScreen>
  );
}
