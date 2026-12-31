import type { Metadata } from "next";
import Link from "next/link";
import { LegalText } from "@/components/LegalText";
import { ui } from "@/components/ui";
import { mustAnswer } from "@/lib/server/answered";
import { noticeNow } from "./notice";

export const metadata: Metadata = { title: "Privacy notice" };
// One line depends on an admin switch (captains and treasurers seeing "Last seen").
export const dynamic = "force-dynamic";

/** The words live in shared/legal.ts (the app shows the same text). */
export default async function PrivacyPage() {
  const doc = await noticeNow();
  mustAnswer();
  return <LegalText doc={doc} also={<> See also our <Link href="/terms" className={ui.link}>Terms of Service</Link>.</>} />;
}
