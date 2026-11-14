import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { StatementFonts } from "@/lib/statement-pdf";

/** The app's font for the match PDF, read once per server instance. */
const DIR = path.join(process.cwd(), "node_modules", "@fontsource", "plus-jakarta-sans", "files");
const file = (subset: "latin" | "latin-ext", weight: number) => readFile(path.join(DIR, `plus-jakarta-sans-${subset}-${weight}-normal.woff`));

let cached: Promise<StatementFonts> | null = null;
export function statementFonts(): Promise<StatementFonts> {
  cached ??= Promise.all([file("latin", 400), file("latin", 700), file("latin", 800), file("latin-ext", 400), file("latin-ext", 700)])
    .then(([regular, bold, extraBold, regularExt, boldExt]) => ({ regular, bold, extraBold, regularExt, boldExt }))
    .catch((e) => { cached = null; throw e; });
  return cached;
}
