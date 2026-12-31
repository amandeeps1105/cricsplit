import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAQS } from "@shared/guide";
import { FAQ_GROUPS } from "@/components/site/faq-groups";
import { websitePath } from "./website";

const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const PHONES = [
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
];
const TABLETS = [
  "Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
];

describe("which look a logged-out visitor gets", () => {
  it("computers and tablets: the website's", () => {
    for (const ua of [PC, ...TABLETS]) {
      expect(websitePath("/help", ua)).toBe("/site/help");
      expect(websitePath("/account/confirm-change", ua)).toBe("/site/account/confirm-change");
      expect(websitePath("/check/abc", ua)).toBe("/site/check/abc");
    }
  });
  it("phones: the app's own, always", () => {
    for (const ua of PHONES) for (const p of ["/help", "/login", "/join/abc"]) expect(websitePath(p, ua)).toBeNull();
  });
  it("no other page has a website version", () => {
    for (const p of ["/", "/teams", "/bot-check", "/auth/confirm", "/join", "/join/a/b", "/site/help"]) expect(websitePath(p, PC)).toBeNull();
  });
  it("every page it names is there", () => {
    for (const p of ["/help", "/terms", "/privacy", "/licences", "/login", "/email-confirmed", "/account/confirm-change"]) {
      expect(existsSync(`src/app${websitePath(p, PC)}/page.tsx`), p).toBe(true);
    }
    for (const p of ["check", "join"]) expect(existsSync(`src/app/site/${p}/[code]/page.tsx`)).toBe(true);
  });
});

it("every question in Help is in exactly one group on the website", () => {
  expect(FAQ_GROUPS.flatMap(([, questions]) => questions).sort()).toEqual(FAQS.map((f) => f.q).sort());
});
