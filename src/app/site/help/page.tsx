import type { Metadata } from "next";
import { SiteContact } from "@/components/site/SiteContact";
import { SiteHelp } from "@/components/site/SiteHelp";
import { Strip } from "@/components/site/SiteShell";

export const metadata: Metadata = { title: "Help" };

export default function SiteHelpPage() {
  return <><Strip look="a" title="How it works" /><SiteHelp /><SiteContact /></>;
}
