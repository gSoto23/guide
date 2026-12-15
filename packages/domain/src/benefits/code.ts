/**
 * The Guidesk Benefits code (spec 028 FR-002, FR-005; ADR-0014): `{PREFIX}-{XXXX}-{XXXX}`, a zone
 * prefix of 2 or 3 capital letters (or, outside every zone, the property's 2-letter country code)
 * and 8 symbols from an alphabet without look-alikes. Codes are
 * drawn by the database (`benefit_code_draw`, research R5); this module reads what people type.
 */
export const BENEFIT_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const BENEFIT_CODE_RANDOM_LENGTH = 8;
export const ZONE_PREFIX_PATTERN = /^[A-Z]{2,3}$/;
export const BENEFIT_CODE_PATTERN = /^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/;

export type ParsedBenefitCode =
  { ok: true; code: string } | { ok: false; error: "format" | "unknown_prefix" };

const SEPARATORS = /[\s\-‐-―]+/g;
const RANDOM_PART = /^[2-9A-HJKMNP-TV-Z]{8}$/;

/**
 * Normalizes typed input (any case, spaces and dashes) and refuses what cannot be a code before
 * any lookup: a wrong length, a symbol outside the alphabet, or a prefix outside `knownPrefixes`
 * (the zones' prefixes and the country codes that codes are issued with).
 */
export function parseBenefitCode(
  input: string,
  knownPrefixes: readonly string[],
): ParsedBenefitCode {
  const compact = input.replace(SEPARATORS, "").toUpperCase();
  const prefixLength = compact.length - BENEFIT_CODE_RANDOM_LENGTH;
  if (prefixLength !== 2 && prefixLength !== 3) return { ok: false, error: "format" };
  const prefix = compact.slice(0, prefixLength);
  const random = compact.slice(prefixLength);
  if (!ZONE_PREFIX_PATTERN.test(prefix) || !RANDOM_PART.test(random)) {
    return { ok: false, error: "format" };
  }
  if (!knownPrefixes.includes(prefix)) return { ok: false, error: "unknown_prefix" };
  return { ok: true, code: `${prefix}-${random.slice(0, 4)}-${random.slice(4)}` };
}

/** The code spelled out for screen readers: one character at a time, a pause between groups. */
export function formatBenefitCodeForSpeech(code: string): string {
  return code
    .split("-")
    .map((group) => group.split("").join(" "))
    .join(", ");
}

/**
 * The code as staff lists show it (spec 033 FR-032): the zone prefix and the last four symbols, so
 * support can match it with the guest without the list holding usable codes.
 */
export function maskBenefitCode(code: string): string {
  const match = /^([A-Z]{2,3})-[^-]{4}-([^-]{4})$/.exec(code);
  return match ? `${match[1]}-••••-${match[2]}` : "••••";
}
