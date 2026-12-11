/**
 * How Guidesk pays a host (spec 031 US4, FR-025 to FR-027, research D10): a Costa Rica IBAN or a
 * SINPE Móvil number, with the holder's name and ID number. The values are encrypted; screens show
 * only the masked hint.
 */
export const PAYOUT_METHODS = ["iban", "sinpe_movil"] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export interface PayoutDetailsValue {
  method: PayoutMethod;
  number: string;
  holderName: string;
  holderId: string;
}

export type PayoutDetailsProblem = "invalid_iban" | "invalid_sinpe" | "invalid_holder";

/** Spaces, dots and hyphens people type between groups. */
const SEPARATORS = /[\s.-]/g;

/** `CR05 0152 0200 1026 2840 66` → `CR05015202001026284066`. */
export function normalizeIban(input: string): string {
  return input.replace(SEPARATORS, "").toUpperCase();
}

/** A Costa Rica IBAN: `CR`, 22 characters, digits after the country, ISO 7064 mod 97-10. */
export function isCostaRicaIban(iban: string): boolean {
  if (!/^CR\d{20}$/.test(iban)) return false;
  // The country and check digits move to the end; letters become numbers (A = 10 … Z = 35).
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  let remainder = 0;
  for (const digit of rearranged) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}

/** `8888-5634` → `88885634`. */
export function normalizeSinpe(input: string): string {
  return input.replace(SEPARATORS, "");
}

/** A Costa Rica mobile number: 8 digits starting with 5, 6, 7 or 8. */
export function isSinpeMovil(number: string): boolean {
  return /^[5-8]\d{7}$/.test(number);
}

/** The holder's ID: 5 to 20 letters or digits once separators are dropped (cédula, DIMEX, passport). */
export function normalizeHolderId(input: string): string {
  return input.replace(SEPARATORS, "").toUpperCase();
}

/** Characters no holder name needs: controls, zero-width marks, bidi overrides and isolates. */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE_NAME = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/**
 * Checks and normalizes what the host typed. Returns the clean value, or the problem to show next
 * to the field.
 */
export function parsePayoutDetails(
  input: PayoutDetailsValue,
): { ok: true; value: PayoutDetailsValue } | { ok: false; problem: PayoutDetailsProblem } {
  const number =
    input.method === "iban" ? normalizeIban(input.number) : normalizeSinpe(input.number);
  if (input.method === "iban" && !isCostaRicaIban(number)) {
    return { ok: false, problem: "invalid_iban" };
  }
  if (input.method === "sinpe_movil" && !isSinpeMovil(number)) {
    return { ok: false, problem: "invalid_sinpe" };
  }
  // The name goes into the bank file: control, zero-width and bidi characters are dropped
  // (review NIT 12), after whitespace becomes single spaces.
  const holderName = input.holderName.replace(/\s+/g, " ").replace(UNSAFE_NAME, "").trim();
  const holderId = normalizeHolderId(input.holderId);
  if (holderName.length < 2 || holderName.length > 100 || !/^[A-Z0-9]{5,20}$/.test(holderId)) {
    return { ok: false, problem: "invalid_holder" };
  }
  return { ok: true, value: { method: input.method, number, holderName, holderId } };
}

/** The masked hint, the only part any screen shows: `IBAN ···· 4066`, `SINPE Móvil ···· 5634`. */
export function payoutHint(method: PayoutMethod, number: string): string {
  return `${method === "iban" ? "IBAN" : "SINPE Móvil"} ···· ${number.slice(-4)}`;
}
