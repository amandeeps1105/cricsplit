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
      <body style={{ fontFamily: "system-ui, sans-serif", background: "linear-gradient(180deg, #c7dcea, #f3f5f7 55%)", color: "#0b0f14", margin: 0, minHeight: "100vh" }}>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "4rem 1.25rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#5b6573" }}>We&apos;ve been told about it. Reload the page to try again.</p>
          <button onClick={() => location.reload()}
            style={{ marginTop: 16, minHeight: 52, padding: "12px 28px", borderRadius: 999, border: 0, background: "#0b0f14", color: "#fff", fontWeight: 600, fontSize: 16 }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
