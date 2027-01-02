import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly } from "@/lib/actions/result";
import {
  isProofPath, PROOF_MAX_SIDE, PROOF_MAX_UPLOAD_BYTES, PROOF_TEXT, sniffImage,
} from "@shared/proof";
import { serverLog } from "./log";
import { looksSame, packLook, proofLook, unpackLook } from "./proof-look";

/**
 * Payment screenshots (section T). Shared by the website (/api/payments/screenshot and its
 * server actions) and the app (/api/v1/payments/screenshot).
 *
 * The file never goes straight from the phone to storage: the server checks it really is a
 * PNG or JPG, re-draws it as a plain JPG (which drops anything hidden in it and the photo's
 * location), and uploads that copy as the player into a name only the server can get
 * (start_payment_proof needs CRON_SECRET). Nothing here uses a key that bypasses the rules.
 */
export const PROOF_BUCKET = "payment-proofs";
/** Signed links last 5 minutes. */
export const PROOF_LINK_SECONDS = 300;

type Result<T> = ({ ok: true } & T) | { ok: false; error: string; status?: number };

/** The clean copy: turned upright, at most 1600 px on its longest side, JPG, no metadata. */
export async function redrawProof(bytes: Uint8Array): Promise<Buffer | null> {
  try {
    return await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({ width: PROOF_MAX_SIDE, height: PROOF_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * The screenshot's fingerprint for the "already used for another payment" check: SHA-256 of the
 * bytes the server received (code review finding 1, 18 Dec 2026, owner's option B). The "hash"
 * the website and the app still send is ignored: anyone calling the API directly could make it up,
 * and it was taken from the original picture, not the shrunk copy that is uploaded.
 */
export function proofFingerprint(file: Uint8Array): string {
  return createHash("sha256").update(file).digest("hex");
}

/** Upload one screenshot for the logged-in player (the client acts as him). Returns its file name. */
export async function uploadProof(
  supabase: SupabaseClient, input: { team: string; file: Uint8Array; player?: string; hash?: string; ref?: string },
): Promise<Result<{ path: string }>> {
  const key = process.env.CRON_SECRET;
  if (!key) return { ok: false, error: "Screenshots aren't set up yet. Enter the UTR instead.", status: 503 };
  if (!/^[0-9a-f-]{36}$/.test(input.team)) return { ok: false, error: PROOF_TEXT.failed };
  if (input.player && !/^[0-9a-f-]{36}$/.test(input.player)) return { ok: false, error: PROOF_TEXT.failed };
  if (input.file.byteLength === 0) return { ok: false, error: PROOF_TEXT.wrongType };
  if (input.file.byteLength > PROOF_MAX_UPLOAD_BYTES) return { ok: false, error: PROOF_TEXT.tooBig, status: 422 };
  if (!sniffImage(input.file)) return { ok: false, error: PROOF_TEXT.wrongType, status: 422 };

  // The name (and the checks: in the team, not used before, 10 an hour) before any heavy work.
  // A captain/treasurer recording a payment uploads for that player (section T2).
  const { data: path, error } = await supabase.rpc("start_payment_proof", {
    p_key: key, p_team: input.team, p_hash: proofFingerprint(input.file), p_player: input.player || null,
  });
  if (error || !isProofPath(path)) return { ok: false, error: error ? friendly(error) : PROOF_TEXT.failed };

  const clean = await redrawProof(input.file);
  if (!clean) {
    await discardProof(supabase, path);
    return { ok: false, error: PROOF_TEXT.unreadable, status: 422 };
  }
  const { error: upErr } = await supabase.storage.from(PROOF_BUCKET)
    .upload(path, clean, { contentType: "image/jpeg", upsert: false, cacheControl: "300" });
  if (upErr) {
    serverLog(`payment proof upload failed: ${upErr.message}`, { area: "uploads" });
    return { ok: false, error: PROOF_TEXT.failed, status: 502 };
  }
  await lookAround(supabase, key, path, clean, input.ref);
  return { ok: true, path };
}

/**
 * Does it look like another payment's screenshot? Kept with the file, for the captain's warning (2 Jan 2027). `ref`: the CricSplit
 * code the app read in the picture. Never in the way of the upload.
 */
async function lookAround(supabase: SupabaseClient, key: string, path: string, clean: Buffer, ref?: string) {
  try {
    const [look, { data, error }] = await Promise.all([proofLook(clean), supabase.rpc("proof_looks", { p_key: key, p_path: path })]);
    if (error) throw new Error(error.message);
    const like = ((data ?? []) as { payment_id: string; look: string }[]).find((r) => looksSame(look, unpackLook(r.look)));
    const { error: noteErr } = await supabase.rpc("note_proof", {
      p_key: key, p_path: path, p_look: packLook(look), p_like: like?.payment_id ?? null, p_ref: ref ?? null,
    });
    if (noteErr) throw new Error(noteErr.message);
  } catch (e) {
    serverLog(`look-alike check failed: ${(e as Error).message}`, { area: "uploads", level: "warn" });
  }
}

/** "Remove" before submitting: marked by the database, then deleted. */
export async function discardProof(supabase: SupabaseClient, path: string) {
  if (!isProofPath(path)) return;
  const { error } = await supabase.rpc("discard_payment_proof", { p_path: path });
  if (!error) await supabase.storage.from(PROOF_BUCKET).remove([path]);
}

/** Change (or add) the screenshot of my payment In Review; the old file is deleted. */
export async function replaceProof(supabase: SupabaseClient, paymentId: string, path: string): Promise<{ error?: string; ok?: boolean }> {
  if (!isProofPath(path)) return { error: PROOF_TEXT.failed };
  const { data: old, error } = await supabase.rpc("replace_payment_proof", { p_payment: paymentId, p_proof: path });
  if (error) return { error: friendly(error) };
  if (isProofPath(old)) await supabase.storage.from(PROOF_BUCKET).remove([old]);
  return { ok: true };
}

/** 5-minute links to the screenshots of these payments that this person may see. */
export async function proofLinks(supabase: SupabaseClient, paymentIds: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (paymentIds.length === 0) return links;
  const { data } = await supabase.rpc("payment_proof_paths", { p_payments: paymentIds });
  const rows = (data ?? []) as { payment_id: string; path: string }[];
  if (rows.length === 0) return links;
  const { data: signed } = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(rows.map((r) => r.path), PROOF_LINK_SECONDS);
  const byPath = new Map((signed ?? []).filter((s) => s.signedUrl && !s.error).map((s) => [s.path, s.signedUrl]));
  for (const r of rows) {
    const url = byPath.get(r.path);
    if (url) links.set(r.payment_id, url);
  }
  return links;
}

/** The admin opens the screenshot of a dispute that allowed it (logged; player and captain told). */
export async function adminProofLink(supabase: SupabaseClient, reportId: string): Promise<{ error?: string; url?: string }> {
  const { data: path, error } = await supabase.rpc("admin_view_payment_proof", { p_report: reportId });
  if (error) return { error: friendly(error) };
  if (!isProofPath(path)) return { error: "There's no screenshot for this payment." };
  const { data } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(path, PROOF_LINK_SECONDS);
  return data?.signedUrl ? { url: data.signedUrl } : { error: "The screenshot couldn't be opened. Try again." };
}

/** Nightly: delete what's due (30 days after approval/Not received, changed, unattached, deleted players). */
export async function cleanUpProofs(supabase: SupabaseClient, key: string): Promise<number> {
  const { data, error } = await supabase.rpc("cron_payment_proofs_due", { p_key: key });
  if (error) throw new Error("proof clean-up: " + error.message);
  const paths = ((data ?? []) as string[]).filter(isProofPath);
  let forgotten = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    await supabase.storage.from(PROOF_BUCKET).remove(chunk);
    const { data: n } = await supabase.rpc("cron_payment_proofs_deleted", { p_key: key, p_paths: chunk });
    forgotten += Number(n ?? 0);
  }
  return forgotten;
}

/** Reads "file", "team" and "player" from an upload form ("hash", still sent by clients, is ignored). */
export async function readProofForm(request: Request): Promise<{ team: string; file: Uint8Array; player?: string; ref?: string } | "too_big" | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > PROOF_MAX_UPLOAD_BYTES + 64 * 1024) return "too_big";
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return null;
    return {
      team: String(form.get("team") ?? ""), player: String(form.get("player") ?? "") || undefined,
      ref: /^CS-[0-9A-F]{6}$/.exec(String(form.get("ref") ?? ""))?.[0],
      file: new Uint8Array(await file.arrayBuffer()),
    };
  } catch {
    return null;
  }
}

/** The upload request, answered the same way on the website and in the app. */
export async function handleProofUpload(supabase: SupabaseClient, request: Request): Promise<Response> {
  const form = await readProofForm(request);
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (form === "too_big") return reply({ error: PROOF_TEXT.tooBig }, 422);
  if (!form) return reply({ error: PROOF_TEXT.wrongType }, 422);
  const result = await uploadProof(supabase, form);
  return result.ok ? reply({ path: result.path }) : reply({ error: result.error }, result.status ?? 422);
}
