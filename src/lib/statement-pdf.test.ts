import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildStatementPdf } from "./statement-pdf";
import { sampleStatement } from "./statement-sample.test-data";

const read = (...p: string[]) => readFileSync(path.join(process.cwd(), "src/lib", ...p));
const font = (n: string) => read("statement-font-files", `${n}.ttf`);
const files = { light: font("Urbanist_400Regular"), medium: font("Urbanist_500Medium"), semi: font("Urbanist_600SemiBold"), bold: font("Urbanist_700Bold"), rupee: font("Rupee"),
  stadium: read("statement-art", "stadium-day.jpg") };

/** Makes the PDF; with PDF_OUT=<folder> it's also saved there, to look at. */
async function make(name: string, o: Parameters<typeof sampleStatement>[0]) {
  const { data, split } = sampleStatement(o);
  const bytes = await buildStatementPdf(data, split, `https://cricsplit.com/check/${data.token}`, files);
  if (process.env.PDF_OUT) { mkdirSync(process.env.PDF_OUT, { recursive: true }); writeFileSync(path.join(process.env.PDF_OUT, `${name}.pdf`), bytes); }
  return { bytes, doc: await PDFDocument.load(bytes) };
}

describe("match PDF", () => {
  it("two A4 pages with the reference (12 players, 6 costs)", async () => {
    const { bytes, doc } = await make("12", {});
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getTitle()).toBe("CricSplit statement CS-2027-00012");
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
    expect(bytes.length).toBeLessThan(400_000); // small enough to send on WhatsApp
  });

  it.each([["6", { players: 6, costs: 1, settled: true }], ["9", { players: 9, costs: 3 }], ["15", { players: 15 }], ["20", { players: 20 }]] as const)(
    "still two pages for %s players", async (name, o) => expect((await make(name, o)).doc.getPageCount()).toBe(2));

  it("30 players: who paid stays on one page; the split's explanation gets its own", async () =>
    expect((await make("30", { players: 30 })).doc.getPageCount()).toBeLessThanOrEqual(3));

  it("long names and reasons, and ten costs, still fit", async () => {
    expect((await make("long", { long: true })).doc.getPageCount()).toBe(2);
    expect((await make("costs", { costs: 10 })).doc.getPageCount()).toBeLessThanOrEqual(3);
  });
});
