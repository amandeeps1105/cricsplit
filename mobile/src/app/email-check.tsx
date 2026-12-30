import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_INFO } from "@shared/app";
import { PhotoPage } from "@/components/ground";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { Button, EndRoom, FormScreen, Hint, T } from "@/components/pavilion";
import { emailSupport } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** The masked email the code goes to (my_email_check). */
async function loadEmail(): Promise<string | null> {
  const { data } = await supabase.rpc("my_email_check");
  return ((data ?? {}) as { email?: string | null }).email ?? null;
}

/**
 * A number unused for over 6 months (src/app/email-check/page.tsx): numbers get passed on to new
 * people, so before anything else the account's own email confirms it's the same person.
 */
export default function EmailCheck() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { emailChecked, signOut } = useAppSession();
  const q = useQuery({ queryKey: ["email-check"], queryFn: loadEmail, gcTime: 0 });
  return (
    <FormScreen testID="email-check-screen" ground>
      {/* No tab bar here: just room for the phone's own. */}
      <EndRoom.Provider value={32 + insets.bottom}>
      <PhotoPage photo="aerial-low" label="Welcome back" title="Confirm It's You">
        <T style={{ color: c.muted, fontSize: 15, lineHeight: 24, marginBottom: 16, paddingHorizontal: 6 }}>
          This number hasn't been used on CricSplit for over 6 months. Mobile numbers are sometimes passed on to someone new, so we're
          checking it's still you before showing your teams and money.
        </T>
        {q.isPending ? <Hint>Loading…</Hint> : (
          <EmailCodeCheck email={q.data ?? null} title="Check your email" intro="Enter the code we send to the email saved on this account."
            onDone={emailChecked} />
        )}
        <Hint style={{ marginTop: 16, marginBottom: 20, paddingHorizontal: 8, textAlign: "center" }}>
          Can't open that email, or got this number recently? Email{" "}
          <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={emailSupport}>{APP_INFO.supportEmail}</Text>
          {" "}and we'll sort it out.
        </Hint>
        <Button variant="ghost" title="Log out" onPress={signOut} testID="log-out" />
      </PhotoPage>
      </EndRoom.Provider>
    </FormScreen>
  );
}
