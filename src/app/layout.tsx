import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/archivo";
import { APP } from "@/config/app";
import { RotateNotice } from "@/components/RotateNotice";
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
    <html lang="en-IN">
      <body className="antialiased">
        <div className="app-root">{children}</div>
        <RotateNotice />
      </body>
    </html>
  );
}
