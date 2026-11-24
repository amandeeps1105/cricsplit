import type { Metadata } from "next";
import Link from "next/link";
import { PRIVACY } from "@shared/legal";
import { TopBar } from "@/components/kit";
import { LegalText } from "@/components/LegalText";
import { ui } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy notice" };

/** The words live in shared/legal.ts (the app shows the same text). */
export default function PrivacyPage() {
  return (
    <>
    <TopBar backTo="/" title="Privacy notice" />
    <main className={ui.page}>
      <LegalText doc={PRIVACY} also={<> See also our <Link href="/terms" className={ui.link}>Terms of Service</Link>.</>} />
    </main>
    </>
  );
}
