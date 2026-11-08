import { describe, expect, it } from "vitest";
import { cleanUtr, isValidUtr, upiLink } from "./upi";

describe("upiLink", () => {
  it("builds a UPI deep link with the amount in rupees", () => {
    const link = upiLink({ upiId: "vikram@okhdfc", payeeName: "Vikram Rao", amountPaise: 104500, note: "CricSplit Office XI" });
    expect(link).toBe("upi://pay?pa=vikram%40okhdfc&pn=Vikram%20Rao&am=1045.00&cu=INR&tn=CricSplit%20Office%20XI");
  });
});

describe("UTR", () => {
  it("cleans and validates", () => {
    expect(cleanUtr(" 4123 4567 8901 ")).toBe("412345678901");
    expect(isValidUtr("412345678901")).toBe(true);
    expect(isValidUtr("12")).toBe(false);
    expect(isValidUtr("AB1234567890")).toBe(false);
    expect(cleanUtr("UTR: 4123-4567-8901-99")).toBe("412345678901");
  });
});
