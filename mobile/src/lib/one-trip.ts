import { isNetworkError } from "@shared/errors";
import { supabase } from "./supabase";

/**
 * One request per screen (owner, 30 Dec 2026: "a few pages are very slow"). A screen used to ask the database 10 to 20 separate
 * questions, some waiting for others. Now `app_screen()` brings the answers together, and the loaders in data.ts read them from here
 * exactly as they read the separate answers: `rpc` and `read` look in the packet first and only ask the database for what isn't in it.
 * Without a packet (the SQL isn't there yet, or it failed) everything is asked for one by one, as before.
 */

export type Screen = "home" | "team" | "squad" | "payments" | "match";
export interface Answer { data: any; error: { message: string } | null }
export interface Asker {
  /** A database function. In the packet as its name, or "name:id" when it's about a team or match. */
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Answer>;
  /** Rows from a table: from the packet under this name, else asked for. */
  read(key: string, ask: () => PromiseLike<{ data: unknown }>): PromiseLike<Answer>;
  /** Something only the packet has (ask `has` first). */
  packed(key: string): Answer;
  has(key: string): boolean;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const keyOf = (name: string, args?: Record<string, unknown>) =>
  [name, ...Object.values(args ?? {}).filter((v): v is string => typeof v === "string" && UUID.test(v))].join(":");

/** Every question on its own. */
export const oneByOne: Asker = {
  rpc: (name, args) => (args ? supabase.rpc(name, args) : supabase.rpc(name)) as PromiseLike<Answer>,
  read: (_key, ask) => ask() as PromiseLike<Answer>,
  packed: () => ({ data: null, error: null }),
  has: () => false,
};

export function fromPacket(packet: Record<string, unknown>): Asker {
  const has = (key: string) => Object.prototype.hasOwnProperty.call(packet, key);
  const packed = (key: string): Answer => ({ data: packet[key], error: null });
  const found = (key: string) => Promise.resolve(packed(key));
  return {
    has,
    packed,
    rpc: (name, args) => { const key = keyOf(name, args); return has(key) ? found(key) : oneByOne.rpc(name, args); },
    read: (key, ask) => (has(key) ? found(key) : oneByOne.read(key, ask)),
  };
}

/** The database doesn't know app_screen() (its SQL hasn't been run there): not asked again while the app runs. */
let missing = false;

export async function oneTrip(screen: Screen, id?: string): Promise<Asker> {
  if (missing) return oneByOne;
  const { data, error } = await supabase.rpc("app_screen", { p_screen: screen, p_id: id ?? null });
  if (error) {
    const code = (error as { code?: string }).code ?? "";
    // No internet (the database's own errors always have a code): asking twenty more questions won't help. The screen says "You're offline" (offlineSafe).
    if (!/^(PGRST\d+|[0-9A-Z]{5})$/.test(code) && isNetworkError(error)) throw new Error(error.message);
    if (code === "PGRST202") missing = true;
    return oneByOne;
  }
  return data && typeof data === "object" ? fromPacket(data as Record<string, unknown>) : oneByOne;
}

/** For tests. */
export function resetOneTrip() { missing = false; }
