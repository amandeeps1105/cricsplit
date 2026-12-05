import { SENTRY_DSN } from "@/lib/error-reporting";
import { WAIT_MS } from "@/lib/wait-limits";

/**
 * Browser error reports come here first, on our own address, and are passed on
 * to Sentry. Ad blockers and privacy settings often block sentry.io directly,
 * which silently loses errors from players' phones.
 * Only reports for our own Sentry project are passed on, and only small ones.
 */
const MAX_BYTES = 64_000;
const PER_MINUTE = 30;

// Reports per sender in the last minute, on this server instance (a rough cap
// against someone filling our error quota; each instance keeps its own count).
const recent = new Map<string, number[]>();
function tooMany(sender: string) {
  const now = Date.now();
  const times = (recent.get(sender) ?? []).filter((t) => now - t < 60_000);
  times.push(now);
  recent.set(sender, times);
  if (recent.size > 5_000) recent.clear();
  return times.length > PER_MINUTE;
}

export async function POST(request: Request) {
  if (!SENTRY_DSN) return new Response(null, { status: 204 });
  // Only from our own pages: the browser sets Origin and nothing else can fake it for a player.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  try {
    if (!origin || !host || new URL(origin).host !== host) return new Response("Not allowed", { status: 403 });
  } catch {
    return new Response("Not allowed", { status: 403 });
  }
  // Vercel sets x-real-ip itself, so it can't be faked from outside.
  if (tooMany(request.headers.get("x-real-ip") ?? "unknown")) return new Response("Too many", { status: 429 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return new Response("Too large", { status: 413 });
  const ours = new URL(SENTRY_DSN);
  const projectId = ours.pathname.replace(/\//g, "");
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response("Too large", { status: 413 });
  try {
    const header = JSON.parse(new TextDecoder().decode(body).split("\n", 1)[0]) as { dsn?: string };
    const dsn = new URL(header.dsn ?? "");
    if (dsn.host !== ours.host || dsn.pathname.replace(/\//g, "") !== projectId) return new Response("Wrong project", { status: 400 });
  } catch {
    return new Response("Bad report", { status: 400 });
  }
  try {
    const res = await fetch(`https://${ours.host}/api/${projectId}/envelope/`, {
      method: "POST",
      body,
      headers: { "content-type": "application/x-sentry-envelope" },
      signal: AbortSignal.timeout(WAIT_MS.sentry),
    });
    return new Response(null, { status: res.ok ? 200 : 502 });
  } catch {
    // Sentry didn't answer in time (or couldn't be reached): drop this report rather than hang.
    return new Response(null, { status: 502 });
  }
}
