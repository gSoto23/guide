/**
 * Phone numbers for WhatsApp links, the urgent contact and the health center (spec 026, research
 * R5). Stored as digits with the country code; eight digits alone count as Costa Rica.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[+\d\s().-]+$/.test(trimmed)) return null;
  const international = trimmed.startsWith("+") || trimmed.startsWith("00");
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  if (!international && digits.length === 8) digits = `506${digits}`;
  return /^\d{8,15}$/.test(digits) && (international || digits.startsWith("506")) ? digits : null;
}

/** «+506 8888 7777» for a Costa Rica number, «+<digits>» for others. */
export function formatPhone(digits: string): string {
  return digits.length === 11 && digits.startsWith("506")
    ? `+506 ${digits.slice(3, 7)} ${digits.slice(7)}`
    : `+${digits}`;
}
