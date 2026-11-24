import type { Metadata } from "next";
import { TERMS } from "@shared/legal";
import { TopBar } from "@/components/kit";
import { LegalText } from "@/components/LegalText";
import { ui } from "@/components/ui";

export const metadata: Metadata = { title: "Terms of Service" };

/** The words live in shared/legal.ts (the app shows the same text). */
export default function TermsPage() {
  return (
    <>
    <TopBar backTo="/" title="Terms of Service" />
    <main className={ui.page}>
      <LegalText doc={TERMS} />
    </main>
    </>
  );
}
