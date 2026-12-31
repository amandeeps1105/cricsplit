import type { Metadata } from "next";
import Link from "next/link";
import { noticeNow } from "@/app/privacy/notice";
import { SiteLegal } from "@/components/site/SiteLegal";
import { mustAnswer } from "@/lib/server/answered";

export const metadata: Metadata = { title: "Privacy notice" };
export const dynamic = "force-dynamic";

export default async function SitePrivacyPage() {
  const doc = await noticeNow();
  mustAnswer();
  return <SiteLegal doc={doc} look="a" also={<>. See also our <Link href="/terms">Terms of Service</Link>.</>} />;
}
