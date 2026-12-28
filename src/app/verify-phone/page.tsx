import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PhotoPage } from "@/components/PhotoPage";
import { PageNote } from "@/components/PlainPage";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { VerifyPhoneForm } from "./VerifyPhoneForm";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify your number" };

export default async function VerifyPhonePage({ searchParams }: { searchParams: Promise<{ next?: string; change?: string }> }) {
  const { next, change } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  // Already verified: changing a number has its own screen (email link + new-number code).
  if (data.claims.phone) redirect(change ? "/profile/number" : safeNext(next));

  mustAnswer();
  return (
    <PhotoPage photo="aerial-low" label="One quick check" title="Verify Your Mobile Number">
      <VerifyPhoneForm next={safeNext(next)} />
      <PageNote>
        Each player has one CricSplit account, tied to their mobile number. If your captain already added you, this links
        you to your matches.
      </PageNote>
    </PhotoPage>
  );
}
