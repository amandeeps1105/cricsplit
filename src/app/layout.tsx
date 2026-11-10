import { Suspense } from "react";
import { NavProgress } from "@/components/NavProgress";
import { Toaster } from "@/components/Toaster";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import { APP } from "@/config/app";
import { RotateNotice } from "@/components/RotateNotice";
import { TabBar } from "@/components/TabBar";
import { Splash } from "@/components/Splash";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP.name, template: `%s | ${APP.name}` },
  description: APP.tagline,
  metadataBase: new URL(APP.url),
  applicationName: APP.name,
  appleWebApp: { capable: true, title: APP.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b2a1d",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* Before first paint: skip the splash if already shown this session, and apply the
            Light/Dark choice saved on this device (Auto follows the phone). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement;if(sessionStorage.getItem("cs-splash-seen"))d.classList.add("no-splash");var t=localStorage.getItem("cs-theme");if(t==="light"||t==="dark")d.dataset.theme=t}catch(e){}`,
          }}
        />
      </head>
      <body className="antialiased">
        <div className="app-root">{children}</div>
        <TabBar />
        <Toaster />
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <Splash />
        <RotateNotice />
      </body>
    </html>
  );
}
