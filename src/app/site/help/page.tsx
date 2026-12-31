import type { Metadata } from "next";
import { SiteHelp } from "@/components/site/SiteHelp";
import { Strip } from "@/components/site/SiteShell";

export const metadata: Metadata = { title: "Help" };

export default function SiteHelpPage() {
  return <><Strip look="a" title="How it works" /><SiteHelp /></>;
}
