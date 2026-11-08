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

/** UTR / UPI reference: always 12 digits. People paste it with spaces. */
export function cleanUtr(input: string) {
  return input.replace(/\D/g, "").slice(0, 12);
}

export function isValidUtr(utr: string) {
  return /^\d{12}$/.test(utr);
}

export type PayApp = "gpay" | "phonepe" | "paytm" | "cred" | "bhim" | "other_upi";

/** How a player says he paid: a UPI app, or cash. */
export const PAY_OPTIONS: { value: PayApp | "cash"; label: string }[] = [
  { value: "gpay", label: "GPay" },
  { value: "phonepe", label: "PhonePe" },
  { value: "paytm", label: "Paytm" },
  { value: "cred", label: "CRED" },
  { value: "bhim", label: "BHIM" },
  { value: "other_upi", label: "Other UPI app" },
  { value: "cash", label: "Cash" },
];

export const PAY_APP_LABEL: Record<string, string> = Object.fromEntries(PAY_OPTIONS.map((o) => [o.value, o.label]));

/** "GPay", "Cash", "UPI", "Write-off" for a payment row. */
export function paymentMethodLabel(p: { method: string; pay_app?: string | null }) {
  if (p.method === "upi") return p.pay_app ? PAY_APP_LABEL[p.pay_app] ?? "UPI" : "UPI";
  if (p.method === "cash") return "Cash";
  return "Write-off";
}
