import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { StatementFiles } from "@/lib/statement-pdf";

/** The website's font and the day stadium for the match PDF, read once per server instance. next.config.ts sends the files along. */
const read = (...name: string[]) => readFile(path.join(process.cwd(), "src", "lib", ...name));
const font = (name: string) => read("statement-font-files", `${name}.ttf`);

let cached: Promise<StatementFiles> | null = null;
export function statementFiles(): Promise<StatementFiles> {
  cached ??= Promise.all([font("Urbanist_400Regular"), font("Urbanist_500Medium"), font("Urbanist_600SemiBold"), font("Urbanist_700Bold"), font("Rupee"),
    read("statement-art", "stadium-day.jpg")])
    .then(([light, medium, semi, bold, rupee, stadium]) => ({ light, medium, semi, bold, rupee, stadium }))
    .catch((e) => { cached = null; throw e; });
  return cached;
}
