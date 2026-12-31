/** Buttons and links on the website are capitalised, small words aside (owner, 31 Dec 2026): "Tell the Captain You've Paid". */
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);

export function titleCase(text: string): string {
  if (text.includes("@")) return text; // an email address
  const words = text.split(" ");
  return words.map((w, i) => {
    const starts = i === 0 || /[.?!:]$/.test(words[i - 1]), ends = i === words.length - 1 || /[.?!]$/.test(w);
    return !starts && !ends && SMALL.has(w) ? w : w.replace(/[a-z]/i, (c) => c.toUpperCase());
  }).join(" ");
}
