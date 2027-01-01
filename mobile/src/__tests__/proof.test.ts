/**
 * Payment screenshots in the app (section T): the file is checked by its first bytes, the original is hashed,
 * the picture is shrunk to 1600 px at most, and it goes to our server with the player's login.
 */
import { File } from "expo-file-system";
import { ImageManipulator } from "expo-image-manipulator";
import { convertFormDataAsync } from "expo/src/winter/fetch/convertFormData";
import { Sentry } from "@/lib/sentry";
import { discardProof, proofLinks, replaceProof, uploadProof } from "@/lib/proof";

jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" }, APP_HEADER: "android/0.5.2" }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digest: jest.fn(async () => new Uint8Array(32).fill(0xab).buffer),
}));
const mockRpc = jest.fn();
const mockStorage = { remove: jest.fn(), createSignedUrls: jest.fn() };
jest.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
    storage: { from: () => mockStorage },
  },
}));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const SMALL = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const PATH = "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/0123456789abcdef0123456789abcdef.jpg";
const fetchMock = jest.fn();

/** The picked file and the shrunk copy, as expo-file-system sees them. */
function files(original: { size: number; bytes: Uint8Array }, smallSize = 200_000) {
  (File as unknown as jest.Mock).mockImplementation((uri: string) => (uri === "file:///small.jpg"
    ? { size: smallSize, name: "small.jpg", type: "image/jpeg", bytes: async () => SMALL }
    : { size: original.size, bytes: async () => original.bytes }));
}
function shrinker(width: number, height: number) {
  const resize = jest.fn(() => ({ renderAsync: async () => ({ width: 1600, height: 1600, saveAsync: async () => ({ uri: "file:///small.jpg" }) }) }));
  (ImageManipulator.manipulate as jest.Mock).mockReturnValue({
    resize, renderAsync: async () => ({ width, height, saveAsync: async () => ({ uri: "file:///small.jpg" }) }),
  });
  return resize;
}

beforeEach(() => {
  mockRpc.mockReset();
  for (const f of Object.values(mockStorage)) f.mockReset();
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ path: PATH }) });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("uploadProof", () => {
  it("hashes the original, shrinks a big picture to 1600 px and uploads it with the player's login", async () => {
    files({ size: 900_000, bytes: PNG });
    const resize = shrinker(1080, 2400);
    const r = await uploadProof("file:///picked.png", "team-1", "player-2");
    expect(r).toEqual({ proof: { path: PATH, preview: "file:///small.jpg" } });
    expect(resize).toHaveBeenCalledWith({ width: 720, height: 1600 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://beta.cricsplit.com/api/v1/payments/screenshot");
    expect(init.headers).toEqual({ authorization: "Bearer tok", "x-cricsplit-app": "android/0.5.2" });
    const body = init.body as FormData;
    expect(body.get("team")).toBe("team-1");
    expect(body.get("player")).toBe("player-2");
    expect(body.get("hash")).toBe("ab".repeat(32));
  });

  // 0.6.0 and 0.7.0 handed over { uri, name, type }: Expo's fetch refused it, no picture ever left the phone, and a stand-in fetch here
  // couldn't show it. So the form is turned into bytes by Expo's own code.
  it("sends a form that Expo's own fetch can really send, with the picture in it", async () => {
    files({ size: 90_000, bytes: PNG });
    shrinker(720, 1500);
    const added: [string, unknown][] = [];
    const append = jest.spyOn(FormData.prototype, "append").mockImplementation(((k: string, v: unknown) => { added.push([k, v]); }) as never);
    await uploadProof("file:///picked.png", "team-1");
    append.mockRestore();
    const { body } = await convertFormDataAsync({ entries: () => added } as unknown as FormData, "b");
    const sent = Buffer.from(body).toString("latin1");
    expect(sent).toContain('name="file"; filename="small.jpg"\r\ncontent-type: image/jpeg\r\n\r\n\xff\xd8\xff\x01\x02\x03');
    expect(sent).toContain('name="team"\r\n\r\nteam-1');
  });

  it("a fault of ours isn't blamed on his connection, and we hear about it", async () => {
    files({ size: 90_000, bytes: PNG });
    shrinker(720, 1500);
    fetchMock.mockRejectedValueOnce(new Error("Unsupported FormDataPart implementation"));
    const r = await uploadProof("file:///picked.png", "team-1");
    expect(r).toEqual({ error: expect.stringMatching(/went wrong in CricSplit/) });
    expect(Sentry.captureException).toHaveBeenCalled();
  });

  it("keeps a small picture's size", async () => {
    files({ size: 90_000, bytes: PNG });
    const resize = shrinker(720, 1500);
    await uploadProof("file:///picked.png", "team-1");
    expect(resize).not.toHaveBeenCalled();
  });

  it("refuses what isn't a PNG or JPG (by its first bytes), and pictures that are too big", async () => {
    files({ size: 90_000, bytes: new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]) });
    expect(await uploadProof("file:///picked.gif", "team-1")).toEqual({ error: "Pick a PNG or JPG screenshot." });
    files({ size: 20 * 1024 * 1024, bytes: PNG });
    expect(await uploadProof("file:///huge.png", "team-1")).toEqual({ error: "That picture is too big. Pick the screenshot from your UPI app." });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes on the server's words, and says so with no signal", async () => {
    files({ size: 90_000, bytes: PNG });
    shrinker(720, 1500);
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: "This screenshot was already used for another payment." }) });
    expect(await uploadProof("file:///picked.png", "team-1")).toEqual({ error: "This screenshot was already used for another payment." });
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    expect(await uploadProof("file:///picked.png", "team-1")).toEqual({ error: expect.stringMatching(/^You're offline/) });
  });
});

describe("discard, replace and view", () => {
  it("Remove marks my upload, then deletes the file", async () => {
    mockRpc.mockResolvedValue({ error: null });
    await discardProof(PATH);
    expect(mockRpc).toHaveBeenCalledWith("discard_payment_proof", { p_path: PATH });
    expect(mockStorage.remove).toHaveBeenCalledWith([PATH]);
    await discardProof("../../etc/passwd");
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("Change swaps the screenshot and deletes the old file", async () => {
    const old = PATH.replace("0123", "9999");
    mockRpc.mockResolvedValue({ data: old, error: null });
    expect(await replaceProof("pay-1", PATH)).toEqual({ ok: true });
    expect(mockRpc).toHaveBeenCalledWith("replace_payment_proof", { p_payment: "pay-1", p_proof: PATH });
    expect(mockStorage.remove).toHaveBeenCalledWith([old]);
  });

  it("5-minute links only for the screenshots the database lets me see", async () => {
    mockRpc.mockResolvedValue({ data: [{ payment_id: "pay-1", path: PATH }] });
    mockStorage.createSignedUrls.mockResolvedValue({ data: [{ path: PATH, signedUrl: "https://signed/1", error: null }] });
    const links = await proofLinks(["pay-1", "pay-2"]);
    expect(mockStorage.createSignedUrls).toHaveBeenCalledWith([PATH], 300);
    expect([...links]).toEqual([["pay-1", "https://signed/1"]]);
  });
});
