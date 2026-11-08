/** UPI payment link (NPCI deep link) that opens GPay, PhonePe, Paytm etc. with the amount filled in. */
export function upiLink(opts: { upiId: string; payeeName: string; amountPaise: number; note: string }) {
  const params = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.payeeName,
    am: (opts.amountPaise / 100).toFixed(2),
    cu: "INR",
    tn: opts.note.slice(0, 50),
  });
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}

/** UTR / UPI reference: 12 digits normally; allow 6-35 letters and digits like the database does. */
export function cleanUtr(input: string) {
  return input.replace(/[^A-Za-z0-9]/g, "");
}

export function isValidUtr(utr: string) {
  return /^[A-Za-z0-9]{6,35}$/.test(utr);
}
