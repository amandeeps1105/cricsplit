import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// Error alerts (Sentry), only when its key is set.
let sentry = "";
try {
  sentry = process.env.NEXT_PUBLIC_SENTRY_DSN ? new URL(process.env.NEXT_PUBLIC_SENTRY_DSN).origin : "";
} catch {}

// Strict browser security rules: only our own site and Supabase may be
// contacted (plus Cloudflare's login bot check), the app can't be framed by other sites, and HTTPS is enforced.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseUrl}`,
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace("https://", "wss://")}${sentry ? ` ${sentry}` : ""}`,
  // The login bot check (Cloudflare Turnstile) runs in its own little frame.
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // Real sites only (local test runs use plain http).
  ...(supabaseUrl.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // Another site opened from ours (or ours opened from it) can't reach back into this tab.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // A tab prepared in the background (or visited) is shown from memory for up to 30 s, then
    // fetched fresh. Saving anything refreshes it at once. Other screens are always fetched fresh.
    staleTimes: { dynamic: 30, static: 30 },
  },
  // The match PDF reads the app's font files at run time.
  outputFileTracingIncludes: {
    "/api/statements/[match]": ["./src/lib/statement-font-files/*.ttf", "./src/lib/statement-art/*.jpg"],
    "/api/v1/admin/statement": ["./src/lib/statement-font-files/*.ttf", "./src/lib/statement-art/*.jpg"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The background helper must always be checked for updates.
      { source: "/start.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
