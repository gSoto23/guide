/**
 * What a cashier types in Validar (spec 029 FR-010): the whole code, or only the 8 symbols after
 * the prefix, which take the business's zone prefix (or its country's outside every zone).
 */
export const MAX_CODE_INPUT_LENGTH = 40;
/** Unknown input is kept for the audit, at most this long. */
export const MAX_TYPED_CODE_LENGTH = 32;

const SEPARATORS = /[\s\-‐-―]+/g;
const RANDOM_PART = /^[2-9A-HJKMNP-TV-Z]{8}$/;
const PREFIX = /^[A-Z]{2,3}$/;

/**
 * The code in its stored form (`LF-7K3Q-M9XA`), or null when the input cannot be a code. A null is
 * still an attempt: the caller records it as an unknown code.
 */
export function normaliseCodeInput(input: string, options: { prefix: string }): string | null {
  if (input.length > MAX_CODE_INPUT_LENGTH) return null;
  const compact = input.replace(SEPARATORS, "").toUpperCase();
  if (compact.length === 8) {
    if (!RANDOM_PART.test(compact) || !PREFIX.test(options.prefix)) return null;
    return `${options.prefix}-${compact.slice(0, 4)}-${compact.slice(4)}`;
  }
  const prefixLength = compact.length - 8;
  if (prefixLength !== 2 && prefixLength !== 3) return null;
  const prefix = compact.slice(0, prefixLength);
  const random = compact.slice(prefixLength);
  if (!PREFIX.test(prefix) || !RANDOM_PART.test(random)) return null;
  return `${prefix}-${random.slice(0, 4)}-${random.slice(4)}`;
}

/** The typed text kept with an unknown result: trimmed and capped. */
export function typedCodeForAudit(input: string): string {
  return input.trim().slice(0, MAX_TYPED_CODE_LENGTH);
}
