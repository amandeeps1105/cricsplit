import { describe, expect, it } from "vitest";
import { isProofHash, isProofPath, proofStatus, shrunkSize, sniffImage } from "./proof";

describe("payment screenshots", () => {
  it("knows PNG and JPG by their first bytes, not the name", () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("png");
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffImage(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull(); // GIF
    expect(sniffImage(new TextEncoder().encode("<svg"))).toBeNull();
    expect(sniffImage(new Uint8Array([]))).toBeNull();
  });

  it("shrinks the longest side to 1600 and never enlarges", () => {
    expect(shrunkSize(1080, 2400)).toEqual({ width: 720, height: 1600 });
    expect(shrunkSize(3000, 1000)).toEqual({ width: 1600, height: 533 });
    expect(shrunkSize(720, 1280)).toEqual({ width: 720, height: 1280 });
  });

  it("checks hashes and file names", () => {
    expect(isProofHash("a".repeat(64))).toBe(true);
    expect(isProofHash("A".repeat(64))).toBe(false);
    expect(isProofHash("a".repeat(63))).toBe(false);
    const id = "1b2c3d4e-0000-4000-8000-000000000001";
    expect(isProofPath(`${id}/${id}/${"f".repeat(32)}.jpg`)).toBe(true);
    expect(isProofPath(`${id}/../${"f".repeat(32)}.jpg`)).toBe(false);
    expect(isProofPath(`${id}/${id}/x.png`)).toBe(false);
  });

  it("says whether there is a screenshot", () => {
    expect(proofStatus({ method: "cash" })).toBeNull();
    expect(proofStatus({ method: "upi", proof_added_at: null })).toBe("none");
    expect(proofStatus({ method: "upi", proof_added_at: "2026-12-05", proof_deleted_at: null })).toBe("kept");
    expect(proofStatus({ method: "upi", proof_added_at: "2026-12-05", proof_deleted_at: "2027-01-05" })).toBe("deleted");
  });
});
