import type { Metadata, Viewport } from "next";
import share from "@/assets/front/share.jpg";
import { Announcement } from "@/components/Announcement";
import { FrontPage } from "@/components/front/FrontPage";
import { APP, IS_BETA } from "@/config/app";
import { landingAnnouncement } from "@/lib/announcement";

const title = `${IS_BETA ? "[Beta] " : ""}${APP.name}: split cricket match costs and collect them`;
const description = "CricSplit works out who owes what after every cricket match, sends each player his share on WhatsApp with a UPI QR code, and helps the captain collect it.";
const picture = { url: share.src, width: share.width, height: share.height, alt: "A cricket stadium seen from above, with the words Match costs, settled." };

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: APP.name, locale: "en_IN", type: "website", images: [picture] },
  twitter: { card: "summary_large_image", title, description, images: [picture] },
};

// The front page has its own sky, the same in light and dark mode.
export const viewport: Viewport = { themeColor: "#a3c4e0" };

/** The public front page (owner, 31 Dec 2026). Logged-in players never see it: the middleware sends them Home. */
export default async function Landing() {
  const announcement = await landingAnnouncement();
  return (
    <>
      {/* Above the page, so it moves down to make room; outside .fp, so it looks as it does on Home. Its colors follow this page's own Day/Night. */}
      <div className="front-note relative z-10 mx-auto w-full max-w-lg px-4"><Announcement data={announcement} className="py-3" /></div>
      <FrontPage />
    </>
  );
}
