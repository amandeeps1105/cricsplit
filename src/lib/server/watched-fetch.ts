import "server-only";
import { isUnexpected } from "@shared/errors";
import { WAIT_MS } from "@/lib/wait-limits";
import { noteUnanswered } from "./answered";
import { serverLog } from "./log";

/**
 * How the server talks to Supabase (owner, 28 Dec 2026): exactly like fetch, but a failure nobody planned for is written down.
 * Before, the person saw "Something went wrong" and the reason was kept nowhere.
 *
 * Only what failed is logged: the database function or table, the error code, the rule or column it named, and the time it took.
 * Never the message itself (it can repeat what was typed), the address (it holds IDs) or the details.
 * It also gives up when Supabase goes silent (WAIT_MS), and notes it so a page never shows made-up zeros (`mustAnswer`).
 * Refusals written for people ("Only the captain can remove players") and ended logins are normal, and not logged.
 */
export const watchedFetch: typeof fetch = async (input, init) => {
  const started = Date.now();
  const call = nameOf(input);
  let res: Response;
  try {
    const limit = AbortSignal.timeout(call.startsWith("storage/") ? WAIT_MS.files : WAIT_MS.database);
    res = await fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
  } catch (e) {
    // A page the person already left isn't a problem.
    if (!(e instanceof Error && e.name === "AbortError")) {
      serverLog(`${call} got no answer`, { area: "database", call, result: "no_answer", ms: Date.now() - started });
      noteUnanswered();
    }
    throw e;
  }
  if (!res.ok) {
    if (res.status >= 500 && res.url.includes("/rest/v1/")) noteUnanswered();
    const labels = await problemIn(res).catch(() => null);
    if (labels) serverLog(`${call} failed`, { area: "database", call, status: res.status, ms: Date.now() - started, ...labels });
  }
  return res;
};

/** "/rest/v1/rpc/save_expense?..." -> "save_expense"; a table by its name; "storage/object" or "auth/token" for the rest. */
export function nameOf(input: RequestInfo | URL): string {
  try {
    const [service, , first, second] = new URL(input instanceof Request ? input.url : String(input)).pathname.split("/").filter(Boolean);
    if (service === "rest") return (first === "rpc" ? second : first) || "rest";
    return `${service}/${first ?? ""}`;
  } catch {
    return "unknown";
  }
}

/** Login ended or out of date: the person is asked to log in again. */
const ENDED_LOGIN = new Set(["PGRST301", "PGRST302", "PGRST303"]);

async function problemIn(res: Response): Promise<{ code?: string; about?: string } | null> {
  // Reading a copy: the caller still gets the answer untouched.
  const body = (await res.clone().json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
  const code = typeof body?.code === "string" && /^[A-Z0-9_]{3,20}$/i.test(body.code) ? body.code : undefined;
  if (res.status >= 500) return { code };
  // Logins and files explain themselves to the person (wrong code, photo too large).
  if (!res.url.includes("/rest/v1/") || (code && ENDED_LOGIN.has(code))) return null;
  const message = typeof body?.message === "string" ? body.message : "";
  // A request to look something up can come back without a body (HEAD); its number says enough.
  if (body && !isUnexpected(message)) return null;
  return { code, about: aboutIn(message) };
}

/** The rule, table, column or function the database named: our own names, never what someone typed. */
export function aboutIn(message: string): string | undefined {
  // The rule first: it says more than its table.
  return (/constraint "([a-z_][a-z0-9_.]*)/i.exec(message) ?? /(?:relation|column|function) "?([a-z_][a-z0-9_.]*)/i.exec(message))?.[1];
}
