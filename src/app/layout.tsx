import { PageMotion } from "@/components/PageMotion";
import { Suspense } from "react";
import { KeepChoices } from "@/components/KeepChoices";
import { NavProgress } from "@/components/NavProgress";
import { Toaster } from "@/components/Toaster";
import type { Metadata, Viewport } from "next";
import { rupee, urbanist } from "./fonts";
import { APP, IS_BETA } from "@/config/app";
import { LAUNCH_SCREENS } from "@/config/launch.mjs";
import { RotateNotice } from "@/components/RotateNotice";
import { HoldStrip } from "@/components/HoldStrip";
import { InAppBrowser } from "@/components/InAppBrowser";
import { TabBar } from "@/components/TabBar";
import { Splash } from "@/components/Splash";
import { SpeedCheck } from "@/components/SpeedCheck";
import { NoLongPressMenu } from "@/components/NoLongPressMenu";
import { NavTracker } from "@/components/BackButton";
import "./globals.css";

export const metadata: Metadata = {
  title: IS_BETA ? { default: `[Beta] ${APP.name}`, template: `[Beta] %s | ${APP.name}` } : { default: APP.name, template: `%s | ${APP.name}` },
  description: APP.tagline,
  metadataBase: new URL(APP.url),
  applicationName: APP.name,
  appleWebApp: {
    capable: true, title: APP.name, statusBarStyle: "default",
    // Shown the moment CricSplit is opened from an iPhone's Home Screen, instead of a black screen.
    // The first frame of the intro (public/start.html), one per screen size.
    startupImage: LAUNCH_SCREENS.map((d: { width: number; height: number; ratio: number }) => ({
      url: `/launch/${d.width * d.ratio}x${d.height * d.ratio}.png`,
      media: `(device-width: ${d.width}px) and (device-height: ${d.height}px) and (-webkit-device-pixel-ratio: ${d.ratio}) and (orientation: portrait)`,
    })),
  },
  formatDetection: { telephone: false },
  // The beta copy is for testing only: keep it out of search engines.
  ...(IS_BETA ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  // The phone's status bar matches the sky at the top of each screen.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#aecbe4" },
    { media: "(prefers-color-scheme: dark)", color: "#090f19" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={`${urbanist.variable} ${rupee.variable}`}>
      <head>
        {/* Before first paint: skip the splash on the front page and once it has been shown on this phone, and apply the
            Light/Dark choice and "hide amounts" saved on this device (Auto follows the phone). The front page's own Day/Night (components/front/mode.ts) is separate from it. Also set up "Add to Home Screen". */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement;if(location.pathname==="/"||sessionStorage.getItem("cs-splash-seen")||localStorage.getItem("cs-splash-shown")||navigator.standalone||matchMedia("(display-mode: standalone)").matches)d.classList.add("no-splash");if(location.pathname==="/"&&localStorage.getItem("cs-front-mode")==="night")d.dataset.front="night";var t=localStorage.getItem("cs-theme");if(t==="light"||t==="dark")d.dataset.theme=t;if(localStorage.getItem("cs-hide-amounts"))d.dataset.hide="1"}catch(e){}` +
              // Keep Chrome's "Install app" offer for our own button (it can fire before the page is ready),
              // and register the background helper that makes CricSplit installable.
              `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__csInstall=e;window.dispatchEvent(new Event("cs-installable"))});` +
              `if("serviceWorker"in navigator)window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})});`,
          }}
        />
      </head>
      <body className="antialiased">
        <KeepChoices />
        {IS_BETA && (
          <div role="note" className="relative z-30 bg-[#e2ae34] px-3 py-1 text-center text-xs font-bold text-[#2e2003]">
            Beta: test data only. Real matches go on cricsplit.com
          </div>
        )}
        <InAppBrowser />
        <Suspense fallback={null}>
          <HoldStrip />
        </Suspense>
        <div className="app-root">{children}</div>
        <TabBar />
        <Toaster />
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <Splash />
        <SpeedCheck />
        <NoLongPressMenu />
        <PageMotion />
        <NavTracker />
        <RotateNotice />
      </body>
    </html>
  );
}
