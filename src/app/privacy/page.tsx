import type { Metadata } from "next";
import Link from "next/link";
import { privacyNow } from "@shared/legal";
import { createClient } from "@/lib/supabase/server";
import { TopBar } from "@/components/kit";
import { LegalText } from "@/components/LegalText";
import { ui } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy notice" };
// One line depends on an admin switch (captains and treasurers seeing "Last seen").
export const dynamic = "force-dynamic";

/** The words live in shared/legal.ts (the app shows the same text). */
export default async function PrivacyPage() {
  let shared = false;
  try {
    const { data } = await (await createClient()).rpc("last_seen_shared");
    shared = data === true;
  } catch {
    /* the notice without that line */
  }
  return (
    <>
    <TopBar backTo="/" title="Privacy notice" />
    <main className={ui.page}>
      <LegalText doc={privacyNow(shared)} also={<> See also our <Link href="/terms" className={ui.link}>Terms of Service</Link>.</>} />
    </main>
    </>
  );
}
