import { describe, expect, it } from "vitest";
import { clockTime, countAnswers, countsText, fromIstInput, istInput, neededText, suggestedReplyBy } from "./availability";

describe("who's playing", () => {
  it("writes the start time", () => {
    expect(["07:30:00", "00:05:00", "12:00:00", "19:15"].map(clockTime)).toEqual(["7:30 am", "12:05 am", "12:00 pm", "7:15 pm"]);
  });
  it("counts answers; Maybe isn't In", () => {
    const c = countAnswers([{ answer: "in" }, { answer: "maybe" }, { answer: null }, { answer: null }, { answer: "out" }]);
    expect(countsText(c)).toBe("1 In | 1 Out | 1 Maybe | 2 haven't replied");
    expect(countsText({ in: 11, out: 0, maybe: 0, waiting: 1 })).toBe("11 In | 0 Out | 1 hasn't replied");
    expect([neededText(9, 11), neededText(11, 11), neededText(13, 11)]).toEqual(["2 more needed for 11", "You have your 11", "2 more than the 11 needed"]);
  });
  it("reads and writes Indian time wherever it runs", () => {
    expect(fromIstInput("2026-12-25T20:00")).toBe("2026-12-25T14:30:00.000Z");
    expect(istInput(new Date("2026-12-25T14:30:00Z"))).toBe("2026-12-25T20:00");
    expect([fromIstInput(""), fromIstInput("2026-13-45T20:00")]).toEqual([null, null]);
  });
  it("suggests a reply-by time that hasn't passed", () => {
    const at = (s: string) => new Date(`${s}:00+05:30`);
    expect(suggestedReplyBy("2026-12-26", "07:30", at("2026-12-20T10:00"))).toBe("2026-12-25T20:00");
    expect(suggestedReplyBy("2026-12-26", "15:00", at("2026-12-25T21:00"))).toBe("2026-12-26T13:00");
    expect(suggestedReplyBy("2026-12-26", "07:30", at("2026-12-26T06:00"))).toBe("2026-12-26T07:30");
    expect(suggestedReplyBy("", "07:30")).toBe("");
  });
});
