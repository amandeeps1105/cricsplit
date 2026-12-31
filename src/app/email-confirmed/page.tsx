import type { Metadata } from "next";
import Link from "next/link";
import { AlertIcon, PaidIcon } from "@/components/icons";
import { PageNote, PlainPage, Verdict } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { TEXT } from "./text";

export const metadata: Metadata = { title: "Email confirmation" };

/**
 * Where an email link lands. Open to everyone: links are usually tapped in a mail app's
 * browser, which isn't logged in to CricSplit, and nobody should need a WhatsApp code just
 * to read "thank you".
 */
export default async function EmailConfirmedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const t = TEXT[status ?? ""] ?? TEXT.failed;
  return (
    <PlainPage brand label="Email confirmation" title={t.title}>
      <Verdict tone={t.ok ? "good" : "bad"} icon={t.ok ? <PaidIcon size={26} /> : <AlertIcon size={26} />}>
        {t.body}
      </Verdict>
      <Link href="/profile" className={`${ui.button} mt-4`}>Open CricSplit</Link>
      <PageNote>You can close this page.</PageNote>
    </PlainPage>
  );
}
