/** Sends a form's own number beside a database call (see `saved_before()` in 20261228190000_save_once.sql). */
export const SAVE_KEY_HEADER = "x-save-key";

export function withSaveKey<T extends { setHeader(name: string, value: string): T }>(call: T, key: string | null | undefined): T {
  return key && /^[0-9a-f-]{36}$/i.test(key) ? call.setHeader(SAVE_KEY_HEADER, key) : call;
}
