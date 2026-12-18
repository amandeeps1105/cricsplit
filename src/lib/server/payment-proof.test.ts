import { createHash } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proofFingerprint, uploadProof } from "./payment-proof";

// Code review finding 1 (18 Dec 2026): the "already used" fingerprint is worked out by the server
// from the file it received; whatever "hash" a client sends is ignored.

const TEAM = "11111111-2222-3333-4444-555555555555";
const PATH = `${TEAM}/66666666-7777-8888-9999-000000000000/${"ab".repeat(16)}.jpg`;

async function png(colour: string) {
  return new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: colour } }).png().toBuffer());
}

function fakeSupabase() {
  const rpc = vi.fn(async (...[name]: [name: string, args?: Record<string, unknown>]) => (name === "start_payment_proof" ? { data: PATH, error: null } : { data: null, error: null }));
  const upload = vi.fn(async () => ({ error: null }));
  return { client: { rpc, storage: { from: () => ({ upload, remove: vi.fn() }) } }, rpc, upload };
}

describe("payment screenshot fingerprint", () => {
  beforeEach(() => vi.stubEnv("CRON_SECRET", "test-server-key"));
  afterEach(() => vi.unstubAllEnvs());

  it("is the SHA-256 of the bytes received", async () => {
    const file = await png("#123456");
    expect(proofFingerprint(file)).toBe(createHash("sha256").update(file).digest("hex"));
    expect(proofFingerprint(file)).not.toBe(proofFingerprint(await png("#654321")));
  });

  it("ignores a made-up hash from the client and sends the server's own", async () => {
    const file = await png("#123456");
    const { client, rpc, upload } = fakeSupabase();
    const made_up = "f".repeat(64);
    const result = await uploadProof(client as never, { team: TEAM, file, hash: made_up });
    expect(result).toEqual({ ok: true, path: PATH });
    const args = rpc.mock.calls.find(([name]) => name === "start_payment_proof")![1]!;
    expect(args.p_hash).toBe(proofFingerprint(file));
    expect(args.p_hash).not.toBe(made_up);
    expect(upload).toHaveBeenCalledOnce();
  });

  it("gives the same screenshot the same fingerprint whatever the client sends, and works with no hash", async () => {
    const file = await png("#123456");
    const a = fakeSupabase();
    const b = fakeSupabase();
    await uploadProof(a.client as never, { team: TEAM, file, hash: "a".repeat(64) });
    await uploadProof(b.client as never, { team: TEAM, file });
    const hashOf = (s: ReturnType<typeof fakeSupabase>) =>
      (s.rpc.mock.calls.find(([name]) => name === "start_payment_proof")![1]!).p_hash;
    expect(hashOf(a)).toBe(hashOf(b));
  });
});
