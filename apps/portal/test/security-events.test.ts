import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { SECURITY_EVENT_TYPES } from "@guidesk/domain";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import { eventName, outcomeName } from "../lib/security-events";

type Translate = Parameters<typeof eventName>[0];

// Staging, 2026-12-16: the security log showed codes such as «billing.card_added».
describe("security log names", () => {
  for (const [locale, messages] of [
    ["es", es],
    ["en", en],
  ] as const) {
    const t = createTranslator({
      locale,
      messages,
      namespace: "settings.log",
    }) as unknown as Translate;

    it(`name every event type in ${locale}, each one differently`, () => {
      const names = SECURITY_EVENT_TYPES.map((type) => [type, eventName(t, type)] as const);
      const unnamed = names.filter(([, name]) => name === t("otherEvent") || /[._]/.test(name));
      expect(unnamed.map(([type]) => type)).toEqual([]);
      expect(new Set(names.map(([, name]) => name)).size).toBe(SECURITY_EVENT_TYPES.length);
    });

    it(`keep no name for a type that no longer exists in ${locale}`, () => {
      const named = Object.entries(messages.settings.log.events).flatMap(([area, events]) =>
        Object.keys(events).map((event) => `${area}.${event}`),
      );
      expect(named.sort()).toEqual([...SECURITY_EVENT_TYPES].sort());
    });

    it(`name each outcome in ${locale} and say nothing for a success`, () => {
      expect(outcomeName(t, "success")).toBeNull();
      const names = (["failure", "denied"] as const).map((outcome) => outcomeName(t, outcome));
      for (const name of names) expect(name).toMatch(/^[A-ZÁÉÍÓÚ][^._]+$/);
      expect(new Set(names).size).toBe(2);
    });

    it(`read plainly for a type this page does not know in ${locale}`, () => {
      for (const type of ["billing.something_new", "unknown", "billing", "__proto__.x"]) {
        expect(eventName(t, type)).toBe(messages.settings.log.otherEvent);
      }
    });
  }
});
