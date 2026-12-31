import type { Metadata } from "next";
import Link from "next/link";
import { TEXT } from "@/app/email-confirmed/text";
import { Message } from "@/components/site/SiteShell";

export const metadata: Metadata = { title: "Email confirmation" };

export default async function SiteEmailConfirmedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const t = TEXT[status ?? ""] ?? TEXT.failed;
  return (
    <Message title={t.title} ok={t.ok} foot="You can close this page." actions={<Link className="cta" href="/profile">Open CricSplit</Link>}>{t.body}</Message>
  );
}
