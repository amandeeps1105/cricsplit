/** Turns "98765 43210", "09876543210" or "+91 98765-43210" into "+919876543210". */
export function toE164(input: string): string | null {
  const trimmed = input.trim();
  let digits = trimmed.replace(/[^0-9]/g, "");
  if (!trimmed.startsWith("+")) {
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10) digits = "91" + digits;
  }
  return /^[1-9][0-9]{7,14}$/.test(digits) ? "+" + digits : null;
}
