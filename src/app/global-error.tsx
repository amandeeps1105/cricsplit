"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort error screen (the whole app failed to load). Reports it, then offers a reload. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body>
        {/* The app's own styles may be what failed: everything this page needs is here, by day and by night. */}
        <style>{`body{margin:0;min-height:100vh;font-family:system-ui,sans-serif;background:linear-gradient(180deg,#aecbe4,#f3f5f7 55%);color:#0b0f14}p{color:#46525f}button{background:#0b0f14;color:#fff}
@media(prefers-color-scheme:dark){body{background:linear-gradient(180deg,#141b26,#06080b 55%);color:#f4f8fc}p{color:#b5c3d2}button{background:#f4f8fc;color:#0b0f14}}`}</style>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "4rem 1.25rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "2.4rem", fontWeight: 300, letterSpacing: "-0.04em", margin: 0 }}>Something went wrong</h1>
          <p>We&apos;ve been told about it. Reload the page to try again.</p>
          <button onClick={() => location.reload()}
            style={{ marginTop: 16, minHeight: 52, padding: "12px 28px", borderRadius: 999, border: 0, fontWeight: 600, fontSize: 16 }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
