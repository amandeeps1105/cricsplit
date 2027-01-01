/**
 * Payment screenshots (section T, 5 Dec 2026): the rules and words the website and the
 * app share. The server re-checks the file and re-draws it; the database decides who
 * may attach, change and see it.
 */

/** Before shrinking, on the phone. */
export const PROOF_MAX_INPUT_BYTES = 15 * 1024 * 1024;
/** What reaches the server after the phone shrank it (Vercel takes 4.5 MB at most). */
export const PROOF_MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** Longest side after shrinking: the UTR and amount stay readable. */
export const PROOF_MAX_SIDE = 1600;
/** Changes allowed while In Review. */
export const PROOF_MAX_CHANGES = 3;
/** Days a screenshot is kept after approval or Not received. */
export const PROOF_KEEP_DAYS = 30;

export const PROOF_TEXT = {
  add: "Add payment screenshot",
  hint: "The screenshot from your UPI app after paying. It shows the amount and the UTR.",
  wrongType: "Pick a PNG or JPG screenshot.",
  tooBig: "That picture is too big. Pick the screenshot from your UPI app.",
  unreadable: "We couldn't read that picture. Pick a PNG or JPG screenshot.",
  failed: "The screenshot didn't upload. Check your connection and try again.",
  /** The app couldn't send it, and it isn't the connection. */
  notSent: "Something went wrong in CricSplit and the screenshot wasn't sent. Enter the UTR instead, or try again.",
  needOne: "Add your payment screenshot, or the UTR if you can't.",
  utrInstead: "Can't upload? Enter the UTR instead",
  /** Shared into the app from another one (0.7.0). */
  shareWrong: "Share a screenshot (a JPG or PNG picture).",
  shareUnreadable: "We couldn't open that picture. Share it again, or take a screenshot of it and share that.",
  none: "No screenshot",
  deleted: `Screenshot deleted after ${PROOF_KEEP_DAYS} days`,
  changed: "Screenshot changed",
  shareWithAdmin: "Let the CricSplit admin see the payment screenshot",
  shareHint: "Only while this dispute is open. You and the captain are told each time the admin opens it.",
} as const;

export type ImageKind = "png" | "jpeg";

/** What the file really is, from its first bytes (not its name). */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  return null;
}

/** A SHA-256 of the original file, as 64 lowercase hex characters. */
export const isProofHash = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);

/** A file name the server handed out: "<team>/<player>/<32 hex>.jpg". */
export const isProofPath = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f]{32}\.jpg$/.test(v);

/** Size to shrink to so the longest side is at most PROOF_MAX_SIDE (never enlarged). */
export function shrunkSize(width: number, height: number, max = PROOF_MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Under the payment, for the captain/treasurer and the player. */
export function proofStatus(p: { method: string; proof_added_at?: string | null; proof_deleted_at?: string | null }) {
  if (p.method !== "upi") return null;
  if (!p.proof_added_at) return "none" as const;
  return p.proof_deleted_at ? ("deleted" as const) : ("kept" as const);
}
