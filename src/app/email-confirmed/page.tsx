import type { Metadata } from "next";
import Link from "next/link";
import { AlertIcon, PaidSignalIcon } from "@/components/icons";
import { PageNote, PlainPage, Verdict } from "@/components/PlainPage";
import { ui } from "@/components/ui";

export const metadata: Metadata = { title: "Email confirmation" };

/**
 * Where an email link lands. Open to everyone: links are usually tapped in a mail app's
 * browser, which isn't logged in to CricSplit, and nobody should need a WhatsApp code just
 * to read "thank you".
 */
const TEXT: Record<string, { title: string; body: string; ok: boolean }> = {
  confirmed: {
    ok: true,
    title: "Thank You for Confirming",
    body: "Your email has been changed. You'll see the new one in your Profile the next time you open CricSplit.",
  },
  half: {
    ok: true,
    title: "Thank You for Confirming",
    body: "One more step: tap the link we sent to your other email. Your email will change as soon as both links are confirmed.",
  },
  done: {
    ok: true,
    title: "Thank You",
    body: "If you just confirmed your email, you're done. Open CricSplit and check your Profile: the new email shows there once the change is complete.",
  },
  expired: {
    ok: false,
    title: "This Link Has Expired",
    body: "It's more than an hour old, or a newer link replaced it. Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
  failed: {
    ok: false,
    title: "This Link Didn't Work",
    body: "Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
};

export default async function EmailConfirmedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const t = TEXT[status ?? ""] ?? TEXT.failed;
  return (
    <PlainPage brand label="Email confirmation" title={t.title}>
      <Verdict tone={t.ok ? "good" : "bad"} icon={t.ok ? <PaidSignalIcon size={26} /> : <AlertIcon size={26} />}>
        {t.body}
      </Verdict>
      <Link href="/profile" className={`${ui.button} mt-4`}>Open CricSplit</Link>
      <PageNote>You can close this page.</PageNote>
    </PlainPage>
  );
}
