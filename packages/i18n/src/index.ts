/** Supported locales (constitution, Principle IX). */
export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * A catalog message by its dotted id, read the way the portal's next-intl reads it: every dot is a
 * level, since no key holds a dot (catalogs.test.ts). Undefined unless the path ends on a string.
 */
export function messageAt(messages: unknown, id: string): string | undefined {
  let node: unknown = messages;
  for (const part of id.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}
