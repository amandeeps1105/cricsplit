/**
 * WhatsApp words both apps use (no React/Next/Node imports here).
 */

/**
 * Meta's error code in a failed message's detail, in plain words (Admin → Messages).
 * Our own send errors keep their text; webhook failures read "WhatsApp couldn't deliver it (<code>)".
 */
const FAIL_REASONS: Record<number, string> = {
  131026: "This number can't get WhatsApp messages (not on WhatsApp, or an old app)",
  131047: "More than 24 hours since the player last messaged CricSplit",
  131049: "WhatsApp held it back: the player gets too many business messages",
  131050: "The player stopped marketing messages from CricSplit",
  131051: "WhatsApp doesn't support this kind of message",
  131053: "The picture couldn't be sent",
  131056: "Too many messages to this number too quickly",
  130472: "WhatsApp is testing something on this player's number",
  131000: "Something went wrong at WhatsApp",
  131042: "A billing problem on the WhatsApp account",
  131048: "WhatsApp limited sending because of spam reports",
  130429: "Too many messages at once (WhatsApp's speed limit)",
  132000: "The message didn't match its approved template",
  132001: "The template isn't approved or doesn't exist",
  132015: "WhatsApp paused this template (low quality)",
  132016: "WhatsApp turned this template off (low quality)",
};
export function failReason(detail: string | null): string | null {
  if (!detail) return null;
  const m = /^WhatsApp couldn't deliver it \((\d+|\?)\)$/.exec(detail);
  if (!m) return detail;
  const code = Number(m[1]);
  return FAIL_REASONS[code] ?? `WhatsApp couldn't deliver it (code ${m[1]})`;
}
