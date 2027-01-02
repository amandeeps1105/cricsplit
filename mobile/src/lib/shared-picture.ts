import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { requireOptionalNativeModule } from "expo";
import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { useSyncExternalStore } from "react";
import { PROOF_MAX_INPUT_BYTES, PROOF_TEXT, sniffImage } from "@shared/proof";
import { readReceipt, type Receipt } from "@shared/receipt";
import { discardProof, uploadProof } from "./proof";

/**
 * A payment screenshot shared into CricSplit from another app (0.7.0, Android). It waits here, in memory with one copy in the
 * app's own cache, while he logs in and fills in the payment; nothing leaves the phone until he submits. The copy is deleted
 * once it's sent or he leaves. Screen: src/app/shared.tsx; the captain's: Record a Payment (team/[id]/payments.tsx).
 */
export type Shared =
  | { status: "none" }
  | { status: "opening"; id: number }
  | { status: "problem"; id: number; text: string }
  | { status: "picture"; id: number; uri: string; /** How many more he shared with it. */ more: number; read: Receipt | null };

const native = requireOptionalNativeModule<{ isRedelivered(): boolean; /** Each share has its own number (ShareActivity.kt). */ shareNumber?(): string | null; returnToSender(): void; readText(uri: string): Promise<string> }>("SharedPicture");
/** Only in GitHub's test copy (.github/workflows/share-check.yml): the login screen then shows what arrived and what was read. */
export const SHARE_CHECK = process.env.EXPO_PUBLIC_SHARE_CHECK === "1";
/** Reading the picture may not keep him waiting (GitHub's virtual phone is much slower than a real one). */
const READ_MS = SHARE_CHECK ? 60_000 : 5000;
/** The link expo-sharing opens the app with ("cricsplitbeta://expo-sharing"). */
export const isShareLink = (path: string) => /^[a-z]+:\/\/expo-sharing\/?(\?.*)?$/.test(path);
/** The picture still waiting, so Android closing the app during the login doesn't lose it, and a finished one never comes back. */
const WAITING = "cs-shared-waiting";
/** The numbers of the shares he's done with: whatever Android hands over again later, they never open twice (2 Jan 2027). */
const DONE = "cs-shared-done";
let number: string | null = null;
async function doneBefore(n: string) {
  try { return (JSON.parse((await AsyncStorage.getItem(DONE)) ?? "[]") as string[]).includes(n); } catch { return false; }
}
async function markDone(n: string | null) {
  if (!n) return;
  try {
    const old = JSON.parse((await AsyncStorage.getItem(DONE).catch(() => null)) ?? "[]") as string[];
    await AsyncStorage.setItem(DONE, JSON.stringify([n, ...old.filter((x) => x !== n)].slice(0, 30)));
  } catch { /* then the other check (WAITING) still holds */ }
}

let now: Shared = { status: "none" };
let nextId = 1;
/** Pictures already handed to Record a Payment: leaving the first screen doesn't drop them. */
let handedOver = 0;
/** What's already on our server for this picture, so trying again doesn't send it twice. */
let sent: { id: number; key: string; path: string; preview: string } | null = null;
const listeners = new Set<() => void>();
function set(s: Shared) {
  now = s;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useShared = () => useSyncExternalStore(subscribe, () => now);
export const sharedNow = () => now;

const folder = () => new Directory(Paths.cache, "shared-picture");
const remove = (uri: string) => { try { new File(uri).delete(); } catch { /* already gone */ } };
function emptyFolder() {
  try { const d = folder(); if (d.exists) d.delete(); } catch { /* the phone clears its cache by itself too */ }
}
let started = false;
/** At start-up: a copy left behind by an app that was closed halfway is deleted. */
export function tidyShared() {
  if (started) return;
  started = true;
  emptyFolder();
}

const within = <V,>(p: Promise<V>, ms: number, otherwise: V) =>
  new Promise<V>((done) => { const t = setTimeout(() => done(otherwise), ms); p.then(done, () => done(otherwise)).finally(() => clearTimeout(t)); });

/** Takes what was just shared, if anything. Called for every share link, logged in or not. */
export async function receiveShared(): Promise<void> {
  let payloads: { value: string; shareType: string }[] = [];
  let again = false;
  let mine: string | null = null;
  try {
    payloads = getSharedPayloads();
    if (payloads.length === 0) return;
    again = native?.isRedelivered() ?? false;
    mine = native?.shareNumber?.() ?? null;
    clearSharedPayloads();
  } catch { return; }
  const id = nextId++;
  drop();
  tidyShared();
  set({ status: "opening", id });
  const from = payloads[0].value;
  if ((mine && await doneBefore(mine)) || (again && (await AsyncStorage.getItem(WAITING).catch(() => null)) !== from)) { if (now.status !== "none" && now.id === id) set({ status: "none" }); return; }
  number = mine;
  const result = await open(id, from, payloads.length - 1);
  // He shared another one meanwhile: that one counts.
  if (now.status === "none" || now.id !== id) { if (result.status === "picture") remove(result.uri); return; }
  if (result.status === "picture") await AsyncStorage.setItem(WAITING, from).catch(() => {});
  set(result);
}

async function open(id: number, from: string, more: number): Promise<Extract<Shared, { status: "picture" | "problem" }>> {
  // Only what another app lends us. A "file:" address, or one of our own, could point at this app's own files.
  if (!from.startsWith("content://") || /^content:\/\/([^/]*@)?com\.cricsplit\.app/i.test(from)) return { status: "problem", id, text: PROOF_TEXT.shareWrong };
  let uri: string;
  try {
    const lent = new File(from);
    if (lent.size > PROOF_MAX_INPUT_BYTES) return { status: "problem", id, text: PROOF_TEXT.tooBig };
    const bytes = await lent.bytes();
    if (bytes.length > PROOF_MAX_INPUT_BYTES) return { status: "problem", id, text: PROOF_TEXT.tooBig };
    const kind = sniffImage(bytes.subarray(0, 16));
    if (!kind) return { status: "problem", id, text: PROOF_TEXT.shareWrong };
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true });
    const copy = new File(dir, `${id}.${kind === "png" ? "png" : "jpg"}`);
    await copy.write(bytes);
    uri = copy.uri;
  } catch (e) {
    return { status: "problem", id, text: PROOF_TEXT.shareUnreadable + (SHARE_CHECK ? ` ${String(e)}` : "") };
  }
  const began = Date.now();
  const text = native ? await within(native.readText(uri), READ_MS, "") : "";
  return { status: "picture", id, uri, more, read: text ? readReceipt(text) : null, ...(SHARE_CHECK ? { took: Date.now() - began, text } : {}) };
}

/** Sends the picture for this team (and player, when the captain records it). Trying again after a problem doesn't send it twice. */
export async function sendShared(teamId: string, player?: string): Promise<{ path: string } | { error: string }> {
  if (now.status !== "picture") return { error: PROOF_TEXT.shareUnreadable };
  const { id, uri, read } = now;
  const key = `${teamId}/${player ?? ""}`;
  if (sent && sent.id === id && sent.key === key) return { path: sent.path };
  forgetSent(true);
  const r = await uploadProof(uri, teamId, player, read?.ref);
  if ("error" in r) return r;
  // He left meanwhile: nothing stays on the server either.
  if (now.status !== "picture" || now.id !== id) { void discardProof(r.proof.path).catch(() => {}); remove(r.proof.preview); return { error: PROOF_TEXT.failed }; }
  sent = { id, key, path: r.proof.path, preview: r.proof.preview };
  return { path: r.proof.path };
}

function forgetSent(unused: boolean) {
  const old = sent;
  sent = null;
  if (!old) return;
  remove(old.preview);
  if (unused) void discardProof(old.path).catch(() => {});
}

function drop(used = false) {
  const old = now;
  forgetSent(!used);
  if (old.status === "picture") remove(old.uri);
}

/** Done with this picture: submitted or recorded (`used`), removed, or he left the screen. */
export function finishShared(id: number, used = false) {
  if (now.status === "none" || now.id !== id) return;
  drop(used);
  void markDone(number);
  number = null;
  void AsyncStorage.removeItem(WAITING).catch(() => {});
  set({ status: "none" });
}

/** Puts CricSplit behind the app the picture was shared from. */
export function returnToSender() { try { native?.returnToSender(); } catch { /* then he simply stays in CricSplit */ } }

/** On to Record a Payment with it. */
export function handOver(id: number) { handedOver = id; }
/** He left the Shared Screenshot screen (unless it went on to Record a Payment). */
export function leftSharedScreen(id: number) { if (handedOver !== id) finishShared(id); }
