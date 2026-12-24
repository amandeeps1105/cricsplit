import type { Metadata } from "next";
import { TERMS } from "@shared/legal";
import { LegalText } from "@/components/LegalText";

export const metadata: Metadata = { title: "Terms of Service" };

/** The words live in shared/legal.ts (the app shows the same text). */
export default function TermsPage() {
  return <LegalText doc={TERMS} />;
}
