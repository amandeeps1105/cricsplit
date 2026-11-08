import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import { APP } from "@/config/app";
import { RotateNotice } from "@/components/RotateNotice";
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
        {/* Skip the splash before first paint if it was already shown this session. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("cs-splash-seen"))document.documentElement.classList.add("no-splash")}catch(e){}`,
          }}
        />
      </head>
      <body className="antialiased">
        <div className="app-root">{children}</div>
        <Splash />
        <RotateNotice />
      </body>
    </html>
  );
}
