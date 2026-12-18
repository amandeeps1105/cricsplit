import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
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
    title: "Thank you for confirming",
    body: "Your email has been changed. You'll see the new one in your Profile the next time you open CricSplit.",
  },
  half: {
    ok: true,
    title: "Thank you for confirming",
    body: "One more step: tap the link we sent to your other email. Your email will change as soon as both links are confirmed.",
  },
  done: {
    ok: true,
    title: "Thank you",
    body: "If you just confirmed your email, you're done. Open CricSplit and check your Profile: the new email shows there once the change is complete.",
  },
  expired: {
    ok: false,
    title: "This link has expired",
    body: "It's more than an hour old, or a newer link replaced it. Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
  failed: {
    ok: false,
    title: "This link didn't work",
    body: "Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
};

export default async function EmailConfirmedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const t = TEXT[status ?? ""] ?? TEXT.failed;
  return (
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        <div className={t.ok ? ui.success : ui.error} role={t.ok ? "status" : "alert"}>
          <h1 className="text-lg font-semibold">{t.title}</h1>
          <p className="mt-1">{t.body}</p>
        </div>
        <p className={ui.hint}>You can close this page.</p>
        <Link href="/profile" className={ui.buttonSmall}>Open CricSplit</Link>
      </div>
    </main>
  );
}
