import { describe, expect, it } from "vitest";
import { SendLine, type SendResult } from "./send-line";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const list = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("SendLine", () => {
  it("sends each message once, never more than 5 at the same time", async () => {
    let now = 0, most = 0;
    const seen: number[] = [];
    const line = new SendLine();
    const left = await line.send(list(23), async (i) => { now += 1; most = Math.max(most, now); seen.push(i); await wait(2); now -= 1; return "sent"; });
    expect(most).toBe(5);
    expect(seen.sort((a, b) => a - b)).toEqual(list(23));
    expect(left).toEqual([]);
    expect(line.counts).toEqual({ sent: 23, failed: 0, skipped: 0 });
  });

  it("stops after 3 without an answer in a row; the rest are given back, none lost or tried twice", async () => {
    const tried: number[] = [];
    const line = new SendLine();
    const left = await line.send(list(30), async (i) => { tried.push(i); await wait(1); return "no_answer"; });
    expect(line.down).toBe(true);
    expect(tried.length).toBeLessThanOrEqual(3 + 4); // the 3, and those already on their way
    expect([...tried, ...left].sort((a, b) => a - b)).toEqual(list(30));
    expect(line.counts.failed).toBe(tried.length);
    // Still down for a second list.
    expect(await line.send([1, 2], async () => "sent")).toEqual([1, 2]);
  });

  it("an answer in between, even a refusal, starts the count again; a skipped one doesn't", async () => {
    const run = async (results: SendResult[]) => { const l = new SendLine(1); const left = await l.send(results, async (r) => r); return [l.down, left.length]; };
    expect(await run(["no_answer", "no_answer", "failed", "no_answer", "no_answer", "sent", "no_answer"])).toEqual([false, 0]);
    expect(await run(["no_answer", "no_answer", "skipped", "no_answer", "sent", "sent"])).toEqual([true, 2]);
  });

  it("one that breaks counts as failed and the others still go", async () => {
    const line = new SendLine();
    await line.send(list(4), async (i) => { if (i === 1) throw new Error("x"); return "sent"; });
    expect(line.counts).toEqual({ sent: 3, failed: 1, skipped: 0 });
  });
});
