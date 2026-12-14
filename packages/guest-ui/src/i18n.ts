import { createTranslator } from "use-intl/core";

/** Guest texts (feature 004 research R10): their own catalogs, so portal pages never carry them. */
export type GuestLocale = "es" | "en";

export type Translate = (key: string, values?: Record<string, string | number>) => string;

/**
 * A translator over one guest catalog (spec 032c R1). The guide passes its statically imported
 * catalogs; the portal's preview passes the chosen language's catalog from its server page.
 */
export function createGuestTranslator(locale: GuestLocale, messages: object): Translate {
  const t = createTranslator({ locale, messages: messages as Record<string, unknown> });
  return (key, values) => (t as unknown as (k: string, v?: object) => string)(key, values);
}
