import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { mustAnswer, noteUnanswered } from "./answered";

it("every page that loads something checks the database answered before showing it", () => {
  const pages = execSync("find src/app -name page.tsx", { encoding: "utf8" }).trim().split("\n");
  const without = pages.filter((p) => { const s = readFileSync(p, "utf8"); return /await (createClient|checkStatement|changeState|googleProblem|joinInfo|noticeNow)\(|joinInfo\(code\)/.test(s) && !s.includes("mustAnswer();"); });
  expect(without).toEqual([]);
});

it("outside a page (a save), a note never carries over to the next thing", () => {
  noteUnanswered();
  expect(() => mustAnswer()).not.toThrow();
});
