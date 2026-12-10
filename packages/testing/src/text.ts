const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const HEX_RUN = /\b[0-9a-f]{16,}\b/gi;

/**
 * The text with generated identifiers (UUIDs and long hex runs such as hashes) replaced, for checks
 * that a short secret such as a 4-digit code never appears: a random ID can hold the same digits,
 * which failed such a check now and then.
 */
export function withoutGeneratedIds(text: string): string {
  return text.replace(UUID, "<id>").replace(HEX_RUN, "<hex>");
}
