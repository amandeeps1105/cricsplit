/**
 * Turns "98765 43210", "09876543210" or "+91 98765-43210" into "+919876543210".
 * Indian mobile numbers only (10 digits starting with 6, 7, 8 or 9), as the
 * database decides (security round, group 2).
 */
export function toE164(input: string): string | null {
  let digits = input.trim().replace(/[^0-9]/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return /^91[6-9][0-9]{9}$/.test(digits) ? "+" + digits : null;
}

/**
 * A made-up number (all one digit, 9000000000, 1234567890-style runs), checked as
 * in the database's junk_mobile(). Takes any form toE164 accepts.
 */
export function isJunkMobile(e164: string): boolean {
  const ten = e164.replace(/[^0-9]/g, "").slice(-10);
  return /^(\d)\1{9}$/.test(ten) || /^\d(\d)\1{8}$/.test(ten)
    || "01234567890123456789".includes(ten) || "98765432109876543210".includes(ten);
}
