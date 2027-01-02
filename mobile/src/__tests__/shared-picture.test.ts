/** A screenshot shared from another app (0.7.0): taking it, keeping it while he logs in, sending it once, leaving nothing behind. */
import { PROOF_TEXT } from "@shared/proof";

// The phone's own storage, which outlives the app.
const mockKept = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true, default: {
    getItem: async (k: string) => mockKept.get(k) ?? null, setItem: async (k: string, v: string) => { mockKept.set(k, v); }, removeItem: async (k: string) => { mockKept.delete(k); },
  },
}));
const mockFiles = new Map<string, Uint8Array>();
jest.mock("expo-file-system", () => {
  class File {
    uri: string;
    constructor(a: string | { uri: string }, b?: string) { this.uri = typeof a === "string" ? a : `${a.uri}/${b}`; }
    get size() { return mockFiles.get(this.uri)?.length ?? 0; }
    async bytes() { const b = mockFiles.get(this.uri); if (!b) throw new Error("gone"); return b; }
    // Like the phone: writing takes a moment, and the file is there only afterwards.
    async write(b: Uint8Array) { await new Promise((r) => setTimeout(r, 5)); mockFiles.set(this.uri, b); }
    delete() { if (!mockFiles.delete(this.uri)) throw new Error("gone"); }
  }
  class Directory {
    uri: string;
    constructor(a: string, b: string) { this.uri = `${a}/${b}`; }
    get exists() { return [...mockFiles.keys()].some((k) => k.startsWith(this.uri)); }
    create() {}
    delete() { for (const k of [...mockFiles.keys()]) if (k.startsWith(this.uri)) mockFiles.delete(k); }
  }
  return { File, Directory, Paths: { cache: "file:///cache" } };
});
const mockPhone = { isRedelivered: jest.fn(() => false), shareNumber: jest.fn((): string | null => null), readText: jest.fn(async () => "") };
jest.mock("expo", () => ({ requireOptionalNativeModule: () => mockPhone }));
const mockSharing = { getSharedPayloads: jest.fn(), clearSharedPayloads: jest.fn() };
jest.mock("expo-sharing", () => ({ getSharedPayloads: () => mockSharing.getSharedPayloads(), clearSharedPayloads: () => mockSharing.clearSharedPayloads() }));
const mockProof = { uploadProof: jest.fn(), discardProof: jest.fn(async () => {}) };
jest.mock("@/lib/proof", () => ({
  uploadProof: (...a: unknown[]) => mockProof.uploadProof(...a), discardProof: (...a: unknown[]) => (mockProof.discardProof as jest.Mock)(...a),
}));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const FROM = "content://com.phonepe.app.provider/receipt.png";
const share = (...values: string[]) => {
  let waiting = values.map((value) => ({ value, shareType: "image", mimeType: "image/png" }));
  mockSharing.getSharedPayloads.mockImplementation(() => waiting);
  mockSharing.clearSharedPayloads.mockImplementation(() => { waiting = []; });
};
const copies = () => [...mockFiles.keys()].filter((k) => k.startsWith("file:///cache/shared-picture"));
// A fresh copy of the module each time: the app starting again.
let S: typeof import("@/lib/shared-picture");
const restart = () => { jest.resetModules(); S = require("@/lib/shared-picture"); };
const picture = () => { const s = S.sharedNow(); if (s.status !== "picture") throw new Error(`not a picture: ${JSON.stringify(s)}`); return s; };

beforeEach(() => {
  mockFiles.clear();
  mockFiles.set(FROM, PNG);
  mockKept.clear();
  mockPhone.isRedelivered.mockReset().mockReturnValue(false);
  mockPhone.shareNumber.mockReset().mockReturnValue(null);
  mockPhone.readText.mockReset().mockResolvedValue("");
  mockProof.uploadProof.mockReset().mockImplementation(async (_u: string, t: string, p?: string) => ({ proof: { path: `${t}/${p ?? "me"}.jpg`, preview: "file:///cache/small.jpg" } }));
  mockProof.discardProof.mockClear();
  restart();
});

it("knows the link a share opens the app with, and no other", () => {
  expect(S.isShareLink("cricsplitbeta://expo-sharing")).toBe(true);
  expect(S.isShareLink("https://cricsplit.com/expo-sharing")).toBe(false);
  expect(S.isShareLink("cricsplitbeta://teams")).toBe(false);
});

it("takes the picture and fills in what it could read", async () => {
  let copyReady = false;
  // The reader opens the copy: it must be finished by then.
  (mockPhone.readText as jest.Mock).mockImplementation(async (uri: string) => { copyReady = mockFiles.has(uri); return "₹500\nUPI transaction ID\n412345678901"; });
  share(FROM);
  await S.receiveShared();
  expect(picture()).toMatchObject({ more: 0, read: { amounts: [50000], utr: "412345678901" } });
  expect(copies()).toHaveLength(1);
  expect(mockProof.uploadProof).not.toHaveBeenCalled();
  expect(copyReady).toBe(true);
});

it("still works when the picture can't be read", async () => {
  mockPhone.readText.mockRejectedValue(new Error("no"));
  share(FROM);
  await S.receiveShared();
  expect(picture().read).toBeNull();
});

it("several at once: takes the first and counts the rest", async () => {
  share(FROM, "content://x/2.png", "content://x/3.png");
  await S.receiveShared();
  expect(picture().more).toBe(2);
});

it("a PDF, a video or a text message: says to share a picture", async () => {
  mockFiles.set("content://x/a.pdf", PDF);
  for (const v of ["content://x/a.pdf", "Paid Rs 500 to Amandeep"]) {
    share(v);
    await S.receiveShared();
    expect(S.sharedNow()).toMatchObject({ status: "problem", text: PROOF_TEXT.shareWrong });
  }
  expect(copies()).toHaveLength(0);
});

it("never opens an address inside the app's own files", async () => {
  mockFiles.set("file:///data/user/0/com.cricsplit.app/secret.png", PNG);
  const own = ["content://com.cricsplit.app.SharingFileProvider/cache/a.png", "content://0@com.cricsplit.app.beta.SharingFileProvider/cache/a.png"];
  for (const v of ["file:///data/user/0/com.cricsplit.app/secret.png", ...own]) {
    mockFiles.set(v, PNG);
    share(v);
    await S.receiveShared();
    expect(S.sharedNow()).toMatchObject({ status: "problem" });
  }
});

it("a picture that's gone: says to share it again", async () => {
  share("content://x/gone.png");
  await S.receiveShared();
  expect(S.sharedNow()).toMatchObject({ status: "problem", text: PROOF_TEXT.shareUnreadable });
});

it("Android opening a finished share again: nothing comes back", async () => {
  share(FROM);
  await S.receiveShared();
  S.finishShared(picture().id, true);
  await new Promise(process.nextTick);
  restart();
  mockPhone.isRedelivered.mockReturnValue(true);
  share(FROM);
  await S.receiveShared();
  expect(S.sharedNow()).toEqual({ status: "none" });
});

it("a finished share never opens again, even when the phone calls it new; the next share does (2 Jan 2027)", async () => {
  mockPhone.shareNumber.mockReturnValue("one");
  share(FROM);
  await S.receiveShared();
  S.finishShared(picture().id);
  await new Promise((r) => setTimeout(r, 5));
  restart();
  share(FROM);
  await S.receiveShared();
  expect(S.sharedNow()).toEqual({ status: "none" });
  mockPhone.shareNumber.mockReturnValue("two");
  share(FROM);
  await S.receiveShared();
  expect(picture()).toBeTruthy();
});

it("sends the CricSplit code it read along with the picture", async () => {
  mockPhone.readText.mockResolvedValue("₹500\nCS-C78A8E Karan S");
  share(FROM);
  await S.receiveShared();
  await S.sendShared("t1", "p2");
  expect(mockProof.uploadProof).toHaveBeenCalledWith(expect.any(String), "t1", "p2", "CS-C78A8E");
});

it("Android closing the app during the login: the picture is still there", async () => {
  share(FROM);
  await S.receiveShared();
  restart();
  mockPhone.isRedelivered.mockReturnValue(true);
  share(FROM);
  await S.receiveShared();
  expect(picture().read).toBeNull();
  expect(copies()).toHaveLength(1);
});

it("the same picture can be shared again on purpose", async () => {
  for (let i = 0; i < 2; i++) {
    share(FROM);
    await S.receiveShared();
    S.finishShared(picture().id);
  }
  expect(S.sharedNow().status).toBe("none");
});

it("keeps no copy once it's sent or removed", async () => {
  for (const used of [true, false]) {
    share(FROM);
    await S.receiveShared();
    mockFiles.set("file:///cache/small.jpg", PNG);
    await S.sendShared("t1");
    S.finishShared(picture().id, used);
    expect([...mockFiles.keys()]).toEqual([FROM]);
    expect(mockProof.discardProof).toHaveBeenCalledTimes(used ? 0 : 1);
  }
});

it("trying again doesn't send the picture twice; another team sends it there and takes back the first", async () => {
  share(FROM);
  await S.receiveShared();
  expect(await S.sendShared("t1")).toEqual({ path: "t1/me.jpg" });
  expect(await S.sendShared("t1")).toEqual({ path: "t1/me.jpg" });
  expect(mockProof.uploadProof).toHaveBeenCalledTimes(1);
  expect(await S.sendShared("t2", "p9")).toEqual({ path: "t2/p9.jpg" });
  expect(mockProof.discardProof).toHaveBeenCalledWith("t1/me.jpg");
});

it("no signal: nothing is sent and the picture stays", async () => {
  mockProof.uploadProof.mockResolvedValue({ error: "You're offline" });
  share(FROM);
  await S.receiveShared();
  expect(await S.sendShared("t1")).toEqual({ error: "You're offline" });
  expect(picture()).toBeTruthy();
});

it("leaving the first screen drops it, unless it went on to Record a Payment", async () => {
  share(FROM);
  await S.receiveShared();
  const id = picture().id;
  S.handOver(id);
  S.leftSharedScreen(id);
  expect(picture().id).toBe(id);
  share(FROM);
  await S.receiveShared();
  S.leftSharedScreen(id);
  const second = picture().id;
  expect(second).not.toBe(id);
  S.leftSharedScreen(second);
  expect(S.sharedNow().status).toBe("none");
});
