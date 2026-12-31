import { SiteShell } from "@/components/site/SiteShell";

/** The website's look of the public pages. Visitors never see "/site" in the address: src/lib/website.ts says who gets these. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
