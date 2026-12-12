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
  first_finalized_at: "2026-11-10T06:00:00Z",
  players: Array.from({ length: players }, (_, i) => ({
    name: i === 0 ? "Amandeep Singh" : i === 1 ? "Rahul Sharma" : i === 4 ? "Vikram Rao" : `Player Number ${i + 1}`,
    waived: i === 2, waive_reason: i === 2 ? "Player of the match" : null,
    notes: i === 2 ? ["Waived: Player of the match"] : i === 3 ? ["Reduced from ₹436 (Ground): Student / not earning"] : [],
    share_paise: i === 2 ? 0 : 43600, paid_paise: i === 0 ? 43600 : i % 3 === 0 ? 43600 : i % 3 === 1 ? 20000 : 0,
    left_paise: i === 0 || i === 2 ? 0 : i % 3 === 0 ? 0 : i % 3 === 1 ? 23600 : 43600,
    collector: i === 0, paid_on: i % 3 === 0 && i ? ["2026-11-11"] : i % 3 === 1 ? ["2026-11-10", "2026-11-12"] : [],
    paid_how: i % 3 === 0 && i ? [{ date: "2026-11-11", method: "UPI", app: "gpay" }]
      : i % 3 === 1 && i !== 4 ? [{ date: "2026-11-10", method: "Cash", app: null }, { date: "2026-11-12", method: "UPI", app: "phonepe" }] : [],
    // Vikram paid ₹800 for the balls (share ₹436): the team owed him ₹364 and paid it back in cash.
    ...(i === 4 ? { paid_paise: 43600, left_paise: 0, upfront_paise: 80000, owed_paise: 36400, owed_left_paise: 0,
      paid_back: [{ date: "2026-11-12", method: "Cash", amount_paise: 36400 }] } : {}),
  })),
  total_paise: 480000, collected_paise: 300000, left_paise: 180000,
});

describe("match PDF", () => {
  it("makes an A4 PDF with the reference and amounts (a 6-player match)", async () => {
    const bytes = await buildStatementPdf(sample(6), "https://cricsplit.com/check/abcdefghijklmnopqrstuvwx", fonts);
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2); // tables on page 1; the money box and terms can go to page 2 (12 Dec 2026)
    expect(doc.getTitle()).toBe("CricSplit statement CS-2026-00042");
  });

  it("carries on to a second page for a big squad", async () => {
    const bytes = await buildStatementPdf(sample(30), "https://cricsplit.com/check/x", fonts);
    if (process.env.PDF_OUT2) writeFileSync(process.env.PDF_OUT2, bytes);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });
});
