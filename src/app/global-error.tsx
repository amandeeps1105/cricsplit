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
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f1f3f1", color: "#14211a", margin: 0 }}>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "4rem 1.25rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#5b6b61" }}>We&apos;ve been told about it. Reload the page to try again.</p>
          <button onClick={() => location.reload()}
            style={{ marginTop: 16, padding: "12px 20px", borderRadius: 12, border: 0, background: "#145c3a", color: "#fff", fontWeight: 600 }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
