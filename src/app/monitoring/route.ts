import { SENTRY_DSN } from "@/lib/error-reporting";

/**
 * Browser error reports come here first, on our own address, and are passed on
 * to Sentry. Ad blockers and privacy settings often block sentry.io directly,
 * which silently loses errors from players' phones.
 * Only reports for our own Sentry project are passed on, and only small ones.
 */
const MAX_BYTES = 200_000;

export async function POST(request: Request) {
  if (!SENTRY_DSN) return new Response(null, { status: 204 });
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
  const res = await fetch(`https://${ours.host}/api/${projectId}/envelope/`, {
    method: "POST",
    body,
    headers: { "content-type": "application/x-sentry-envelope" },
  });
  return new Response(null, { status: res.ok ? 200 : 502 });
}
