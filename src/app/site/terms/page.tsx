import type { Metadata } from "next";
import { TERMS } from "@shared/legal";
import { SiteLegal } from "@/components/site/SiteLegal";

export const metadata: Metadata = { title: "Terms of Service" };

export default function SiteTermsPage() {
  return <SiteLegal doc={TERMS} look="b" />;
}
