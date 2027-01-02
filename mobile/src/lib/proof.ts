import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { friendly as wordsFor, isNetworkError, OFFLINE } from "@shared/errors";
import { isProofPath, PROOF_MAX_INPUT_BYTES, PROOF_MAX_UPLOAD_BYTES, PROOF_TEXT, shrunkSize, sniffImage } from "@shared/proof";
import { APP_HEADER, CONFIG } from "./config";
import { timedFetch, WAIT } from "./net";
import { Sentry } from "./sentry";
import { supabase } from "./supabase";

/**
 * Payment screenshots in the app (section T, APP-ROUND 4l/4m): the same steps as the website's
 * ProofPicker. The phone checks the file really is a PNG/JPG, hashes the original (one
 * screenshot can't prove two payments), shrinks it (longest side 1600, JPG) and sends it to
 * our server, which re-draws it into the private bucket and answers with its file name.
 * Seeing, changing and discarding go straight to the database with the player's login.
 */
export const PROOF_BUCKET = "payment-proofs";
const LINK_SECONDS = 300;
const friendly = (error: { message?: string; code?: string } | null) => (isNetworkError(error) ? OFFLINE : wordsFor(error));

export interface PickedProof {
  path: string;
  /** The shrunk copy on this phone, for the preview. */
  preview: string;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** Opens the gallery (never the camera). Null when the player backs out. */
export async function pickFromGallery(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false, exif: false });
  if (res.canceled || !res.assets?.[0]) return null;
  return res.assets[0].uri;
}

/**
 * Checks, shrinks and uploads a picked picture. `player`: the captain recording someone else's payment (T2). `ref`: the CricSplit code
 * read in a shared picture, so a code that was used already can be noticed.
 */
export async function uploadProof(uri: string, teamId: string, player?: string, ref?: string | null): Promise<{ proof: PickedProof } | { error: string }> {
  try {
    const original = new File(uri);
    if (original.size > PROOF_MAX_INPUT_BYTES) return { error: PROOF_TEXT.tooBig };
    const bytes = await original.bytes();
    if (!sniffImage(bytes.subarray(0, 16))) return { error: PROOF_TEXT.wrongType };
    const hash = hex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));

    let small: { uri: string; size: number };
    try {
      const ctx = ImageManipulator.ImageManipulator.manipulate(uri);
      const first = await ctx.renderAsync();
      const { width, height } = shrunkSize(first.width, first.height);
      const image = width === first.width ? first : await ImageManipulator.ImageManipulator.manipulate(uri).resize({ width, height }).renderAsync();
      const saved = await image.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.88 });
      small = { uri: saved.uri, size: new File(saved.uri).size };
    } catch {
      return { error: PROOF_TEXT.unreadable };
    }
    if (small.size > PROOF_MAX_UPLOAD_BYTES) return { error: PROOF_TEXT.tooBig };

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { error: "Please log in again." };
    const body = new FormData();
    // The file itself, never React Native's old { uri, name, type }: Expo's fetch refuses that before anything is sent (1 Jan 2027).
    body.append("file", new File(small.uri) as unknown as Blob);
    body.append("team", teamId);
    body.append("hash", hash);
    if (player) body.append("player", player);
    if (ref) body.append("ref", ref);
    const res = await timedFetch(`${CONFIG.site}/api/v1/payments/screenshot`, {
      method: "POST", body, headers: { authorization: `Bearer ${token}`, "x-cricsplit-app": APP_HEADER },
    }, WAIT.file);
    const json = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
    if (!res.ok || !isProofPath(json.path)) return { error: json.error ?? PROOF_TEXT.failed };
    return { proof: { path: json.path, preview: small.uri } };
  } catch (e) {
    if (isNetworkError(e as Error)) return { error: OFFLINE };
    // A fault of ours, not his connection: we hear about it (Sentry's filter takes out anything personal).
    Sentry.captureException(e);
    return { error: PROOF_TEXT.notSent };
  }
}

/** "Remove" (or picking another player) before saving: my unattached upload is marked, then deleted. */
export async function discardProof(path: string) {
  if (!isProofPath(path)) return;
  const { error } = await supabase.rpc("discard_payment_proof", { p_path: path });
  if (!error) await supabase.storage.from(PROOF_BUCKET).remove([path]);
}

/** Change (or add) the screenshot of my own payment In Review; the old file is deleted. */
export async function replaceProof(paymentId: string, path: string): Promise<{ ok: true } | { error: string }> {
  const { data: old, error } = await supabase.rpc("replace_payment_proof", { p_payment: paymentId, p_proof: path });
  if (error) return { error: friendly(error) };
  if (isProofPath(old)) await supabase.storage.from(PROOF_BUCKET).remove([old]);
  return { ok: true };
}

/** 5-minute links to the screenshots of these payments that this person may see (the database decides). */
export async function proofLinks(paymentIds: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (paymentIds.length === 0) return links;
  const { data } = await supabase.rpc("payment_proof_paths", { p_payments: paymentIds });
  const rows = (data ?? []) as { payment_id: string; path: string }[];
  if (rows.length === 0) return links;
  const { data: signed } = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(rows.map((r) => r.path), LINK_SECONDS);
  const byPath = new Map((signed ?? []).filter((s) => s.signedUrl && !s.error).map((s) => [s.path, s.signedUrl]));
  for (const r of rows) {
    const url = byPath.get(r.path);
    if (url) links.set(r.payment_id, url);
  }
  return links;
}

/** One payment's link, fetched when tapped (links last 5 minutes, so they're never cached). */
export async function proofLink(paymentId: string) {
  return (await proofLinks([paymentId])).get(paymentId) ?? null;
}
