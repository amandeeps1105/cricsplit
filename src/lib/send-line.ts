/**
 * Sending many WhatsApp messages (owner, 28 Dec 2026): a few at a time instead of one by one, and a stop when WhatsApp
 * doesn't answer several times in a row, so a WhatsApp outage can't use up the whole run (each try waits up to 10 s, and
 * Vercel ends a run after 300 s).
 */
export type SendResult = "sent" | "failed" | "skipped" | "no_answer";

export class SendLine {
  private silent = 0;
  private stopped = false;
  readonly counts = { sent: 0, failed: 0, skipped: 0 };

  constructor(private readonly atOnce = 5, private readonly stopAfter = 3) {}

  /** WhatsApp stopped answering: nothing more is tried on this line. */
  get down() { return this.stopped; }

  /** Sends to everyone, `atOnce` at a time. Returns the ones never tried (only when the line went down). */
  async send<T>(items: readonly T[], one: (item: T) => Promise<SendResult>): Promise<T[]> {
    let next = 0;
    const worker = async () => {
      while (!this.stopped && next < items.length) {
        const item = items[next++];
        // One that breaks counts as failed; the others still go.
        const result = await one(item).catch((): SendResult => "failed");
        if (result === "no_answer") {
          this.counts.failed += 1;
          this.silent += 1;
          if (this.silent >= this.stopAfter) this.stopped = true;
        } else {
          this.counts[result] += 1;
          // A refusal is an answer too. Skipped messages say nothing about WhatsApp.
          if (result !== "skipped") this.silent = 0;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(this.atOnce, items.length) }, worker));
    return items.slice(next);
  }
}
