import { describe, expect, it } from "vitest";
import { shortNames } from "./short-names";

const labels = (...names: string[]) => [...shortNames(names.map((name, i) => ({ id: String(i), name }))).values()];

describe("shortNames", () => {
  it("uses the first name", () => expect(labels("Amandeep Singh", "Neha Kapoor", "Imran")).toEqual(["Amandeep", "Neha", "Imran"]));
  it("adds the last name's initial when two share a first name", () =>
    expect(labels("Rahul Sharma", "rahul Kumar Verma", "Neha Kapoor")).toEqual(["Rahul S.", "rahul V.", "Neha"]));
  it("uses the full name when the initial is the same too", () =>
    expect(labels("Rahul Sharma", "Rahul Singh", "Rahul Verma")).toEqual(["Rahul Sharma", "Rahul Singh", "Rahul V."]));
  it("copes with a single name beside a longer one", () => expect(labels("Rahul", "Rahul Sharma")).toEqual(["Rahul", "Rahul S."]));
});
