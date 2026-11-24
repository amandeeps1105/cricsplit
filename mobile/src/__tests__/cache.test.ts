import { deserialize, PERSISTED, serialize } from "@/lib/query";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

describe("screens kept on the phone", () => {
  it("keeps Map and Set through saving and loading", () => {
    const data = { paidStatus: new Map([["p1", "paid"]]), blocked: new Set(["a"]), n: 3, s: "x", nested: [{ m: new Map([[1, 2]]) }] };
    const back = deserialize(serialize(data));
    expect(back.paidStatus).toBeInstanceOf(Map);
    expect(back.paidStatus.get("p1")).toBe("paid");
    expect(back.blocked).toBeInstanceOf(Set);
    expect(back.blocked.has("a")).toBe(true);
    expect(back.nested[0].m.get(1)).toBe(2);
    expect(back.n).toBe(3);
  });

  it("never keeps screens with another player's real UPI ID, admin or account-safety data", () => {
    for (const k of ["pay", "teamPayments", "admin", "deletionCheck", "numberChange"]) expect(PERSISTED.has(k)).toBe(false);
    for (const k of ["home", "teams", "match", "profile"]) expect(PERSISTED.has(k)).toBe(true);
  });
});
