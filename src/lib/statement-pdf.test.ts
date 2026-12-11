import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildStatementPdf, type StatementData } from "./statement-pdf";

const dir = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files");
const f = (s: string, w: number) => readFileSync(path.join(dir, `plus-jakarta-sans-${s}-${w}-normal.woff`));
const fonts = { regular: f("latin", 400), bold: f("latin", 700), extraBold: f("latin", 800), regularExt: f("latin-ext", 400), boldExt: f("latin-ext", 700) };

export const sample = (players = 12): StatementData => ({
  ref: "CS-2026-00042", token: "abcdefghijklmnopqrstuvwx", issued_at: "2026-11-14T13:12:00Z",
  team_name: "Sky Hawks", match_date: "2026-11-09", opponent: "Infosys", venue: "Sector 21 Ground", finalized_at: "2026-11-10T06:00:00Z",
  match_short_id: "M-SA636J", team_short_id: "T-7KQ3P",
  costs: [
    { category: "ground", description: null, amount_paise: 400000, paid_by: "Amandeep Singh" },
    { category: "balls", description: "2 new balls", amount_paise: 80000, paid_by: "Vikram Rao" },
  ],
  players: Array.from({ length: players }, (_, i) => ({
    name: i === 0 ? "Amandeep Singh" : i === 1 ? "Rahul Sharma" : `Player Number ${i + 1}`,
    waived: i === 2, waive_reason: i === 2 ? "Player of the match" : null,
    notes: i === 2 ? ["Waived: Player of the match"] : i === 3 ? ["Reduced from ₹436 (Ground): Student / not earning"] : [],
    share_paise: i === 2 ? 0 : 43600, paid_paise: i === 0 ? 43600 : i % 3 === 0 ? 43600 : i % 3 === 1 ? 20000 : 0,
    left_paise: i === 0 || i === 2 ? 0 : i % 3 === 0 ? 0 : i % 3 === 1 ? 23600 : 43600,
    collector: i === 0, paid_on: i % 3 === 0 && i ? ["2026-11-11"] : i % 3 === 1 ? ["2026-11-10", "2026-11-12"] : [],
  })),
  total_paise: 480000, collected_paise: 300000, left_paise: 180000,
});

describe("match PDF", () => {
  it("makes a one-page A4 PDF with the reference and amounts", async () => {
    const bytes = await buildStatementPdf(sample(), "https://cricsplit.com/check/abcdefghijklmnopqrstuvwx", fonts);
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("CricSplit statement CS-2026-00042");
  });

  it("carries on to a second page for a big squad", async () => {
    const bytes = await buildStatementPdf(sample(30), "https://cricsplit.com/check/x", fonts);
    if (process.env.PDF_OUT2) writeFileSync(process.env.PDF_OUT2, bytes);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });
});
