import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
type GuestCatalog = { sections: Record<string, string> };

/** The standard blocks' names as guests read them, per guide language. */
export const SECTION_TITLES: Record<"es" | "en", Record<string, string>> = {
  es: (require("@guidesk/i18n/messages/guest.es.json") as GuestCatalog).sections,
  en: (require("@guidesk/i18n/messages/guest.en.json") as GuestCatalog).sections,
};
