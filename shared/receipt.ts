import { cleanUtr, isValidUtr } from "./upi";

/**
 * The amount and the UTR from the words in a payment screenshot (app 0.7.0), only to fill in the boxes. Never proof: a made-up
 * screenshot reads just as well as a real one, and the captain still checks his bank. Nothing here is kept or sent.
 *
 * Careful on purpose: an empty box is better than a wrong number. The reader often sees "₹" as a 2, 7 or F ("₹500" becomes
 * "2500"), so a number counts as an amount only with ₹, Rs or INR in front of it.
 */
export interface Receipt { amounts: number[]; utr: string | null; /** The CricSplit code from the payment note ("CS-7K2Q9A"), when it shows. */ ref?: string | null }

const AMOUNT = /(?:₹|\bRs\.?|\bINR)\s*(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d{2})?(?![\d.,]*\d)/gi;
const TWELVE = /(?<![\d+])\d(?:[ ]?\d){11}(?![ ]?\d)/g;
const UTR_LABEL = /\bUTR\b|\bUPI\s*(?:transaction|txn|ref)|\bref(?:erence)?\.?\s*(?:no|id|number)/i;
/** Ten lakh rupees: more than any match costs. */
const MOST = 100_000_000;

export function readReceipt(text: string): Receipt {
  const amounts = new Set<number>();
  for (const m of text.matchAll(AMOUNT)) {
    const paise = Math.round(Number(m[1].replace(/,/g, "") + (m[2] ?? "")) * 100);
    if (paise > 0 && paise <= MOST) amounts.add(paise);
  }
  const ref = readRef(text);
  return { amounts: [...amounts], utr: readUtr(text), ...(ref ? { ref } : {}) };
}

/** Six digits or letters A to F, so what the reader often mixes up can only mean one thing. Two different codes: neither. */
const MIXED_UP: Record<string, string> = { O: "0", I: "1", L: "1", S: "5", Z: "2", G: "6" };
function readRef(text: string): string | null {
  const found = [...text.matchAll(/(?<![A-Z0-9])CS\s?[-–—]\s?([0-9A-FOILSZG]{6})(?![A-Z0-9])/gi)]
    .map((m) => `CS-${m[1].toUpperCase().replace(/[OILSZG]/g, (x) => MIXED_UP[x])}`);
  const different = [...new Set(found)];
  return different.length === 1 ? different[0] : null;
}

function readUtr(text: string): string | null {
  const label = UTR_LABEL.exec(text);
  if (!label) return null;
  const found = [...text.matchAll(TWELVE)].map((m) => ({ at: m.index, utr: cleanUtr(m[0]) })).filter((x) => isValidUtr(x.utr));
  // A mobile number with 91 in front is 12 digits too: it counts only when it directly follows the label.
  const likely = found.filter((x) => !/^91[6-9]/.test(x.utr) || (x.at > label.index && x.at - label.index < 40));
  const different = [...new Set(likely.map((x) => x.utr))];
  return different.length === 1 ? different[0] : null;
}

/**
 * The amount to start with. What he owes, unless the picture clearly shows one smaller amount (he paid part of it). `seen`:
 * the picture's amount, so the screen can ask him to check when it isn't the one in the box.
 */
export function startAmount(r: Receipt | null, owed: number): { paise: number; seen: number | null } {
  const seen = !r ? null : owed > 0 && r.amounts.includes(owed) ? owed : r.amounts.length === 1 ? r.amounts[0] : null;
  if (seen === null) return { paise: Math.max(0, owed), seen };
  return { paise: owed > 0 ? Math.min(seen, owed) : seen, seen };
}
