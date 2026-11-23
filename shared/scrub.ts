/** Strips numbers, emails, UPI IDs and UTRs from error text before it leaves either app. */
const PHONE = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g;
const EMAIL = /[\w.+-]{1,64}@[\w.-]{1,255}/g; // also catches UPI IDs (name@bank); bounded so long text stays fast
const UTR = /\b\d{12}\b/g;

export function scrubText(text: string) {
  // Error text is never this long in practice; cutting it keeps scrubbing quick.
  const s = text.length > 4000 ? text.slice(0, 4000) + "…" : text;
  return s.replace(EMAIL, "[hidden]").replace(PHONE, "[number]").replace(UTR, "[utr]");
}
