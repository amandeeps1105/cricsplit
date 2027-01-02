import { describe, expect, it } from "vitest";
import { readReceipt, startAmount } from "./receipt";

describe("readReceipt", () => {
  it("reads the amount and UTR from receipts like the UPI apps'", () => {
    expect(readReceipt("To Amandeep Singh\n₹500\nCompleted\nUPI transaction ID\n412345678901\nGoogle transaction ID\nCICAgOjX"))
      .toEqual({ amounts: [50000], utr: "412345678901" });
    expect(readReceipt("Transaction Successful\nPaid to\nAmandeep ₹1,105\nTransaction ID\nT2612011930123456789012\nDebited from\nXXXX1234 ₹1,105\nUTR: 512345678901"))
      .toEqual({ amounts: [110500], utr: "512345678901" });
    expect(readReceipt("Rs. 1,00,250.50\nUPI Ref. No: 6123 4567 8901")).toEqual({ amounts: [10025050], utr: "612345678901" });
  });
  it("never takes a number without ₹, Rs or INR as the amount (₹500 is often read as 2500)", () => {
    // What Google's reader really gave for a made-up ₹500 receipt on GitHub's virtual phone (1 Jan 2027).
    expect(readReceipt("To Test Captain\n7500\nCompleted\n1 Jan 2027, 7:30 pm\nUPI transaction ID\n412345678901")).toEqual({ amounts: [], utr: "412345678901" });
    expect(readReceipt("2500\nPaid\nF500\n7500.00").amounts).toEqual([]);
  });
  it("leaves out half-read amounts, zero and silly ones", () => {
    expect(readReceipt("₹1.105").amounts).toEqual([]);
    expect(readReceipt("₹0 ₹99999999999").amounts).toEqual([]);
  });
  it("gives no UTR when there's no label, two different numbers, or only a phone number", () => {
    expect(readReceipt("412345678901").utr).toBeNull();
    expect(readReceipt("UTR 412345678901\nUPI Ref no 512345678901").utr).toBeNull();
    expect(readReceipt("Paid to +91 98765 43210\nUPI transaction ID is shown in your bank statement after some time").utr).toBeNull();
    expect(readReceipt("UTR T26120119301234567890123").utr).toBeNull();
  });
  it("reads the CricSplit code from the payment note, also with letters mixed up", () => {
    expect(readReceipt("Note\nCS-C78A8E KARAN S, SKY HAWKS V SPARTAN XI 1 JAN").ref).toBe("CS-C78A8E");
    expect(readReceipt("cs - c7BA8e karan").ref).toBe("CS-C7BA8E");
    expect(readReceipt("CS-O1lA5S x").ref).toBe("CS-011A55");
    expect(readReceipt("CS-C78A8E and CS-FFFFFF").ref).toBeUndefined();
    expect(readReceipt("SPECS-C78A8E, CS-C78A8EX").ref).toBeUndefined();
  });
  it("is fine with nothing at all", () => expect(readReceipt("")).toEqual({ amounts: [], utr: null }));
});

describe("startAmount", () => {
  const r = (...amounts: number[]) => ({ amounts, utr: null });
  it("starts with what he owes when nothing was read", () => {
    expect(startAmount(null, 50000)).toEqual({ paise: 50000, seen: null });
    expect(startAmount(r(), 50000)).toEqual({ paise: 50000, seen: null });
  });
  it("takes a smaller amount from the picture (he paid part of it)", () => expect(startAmount(r(25000), 50000)).toEqual({ paise: 25000, seen: 25000 }));
  it("keeps what he owes when the picture shows more, and remembers what it showed", () =>
    expect(startAmount(r(60000), 50000)).toEqual({ paise: 50000, seen: 60000 }));
  it("with several amounts (cashback, balance), only the one he owes counts", () => {
    expect(startAmount(r(2000, 50000), 50000)).toEqual({ paise: 50000, seen: 50000 });
    expect(startAmount(r(2000, 70000), 50000)).toEqual({ paise: 50000, seen: null });
  });
  it("a captain recording money in advance starts with the picture's amount", () => expect(startAmount(r(30000), 0)).toEqual({ paise: 30000, seen: 30000 }));
});
