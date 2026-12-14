import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { GUIDE_TOPICS } from "@guidesk/domain";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import { topicName } from "../lib/guide/labels";

type Translate = Parameters<typeof topicName>[0];

// Staging, 2026-12-14: the builder's «Lo que los huéspedes preguntan y aún falta aquí», the house
// summary's «Falta:» and the publish warnings showed ids such as «arrival.access_steps».
describe("guide topic names", () => {
  for (const [locale, messages] of [
    ["es", es],
    ["en", en],
  ] as const) {
    it(`name every topic in ${locale}`, () => {
      const t = createTranslator({ locale, messages, namespace: "guide" }) as unknown as Translate;
      for (const topic of GUIDE_TOPICS) {
        const name = topicName(t, topic.id);
        expect(name, topic.id).not.toBe(topic.id);
        expect(name, topic.id).not.toContain(".");
      }
    });
  }

  it("shows an unknown id as itself", () => {
    const t = createTranslator({
      locale: "es",
      messages: es,
      namespace: "guide",
    }) as unknown as Translate;
    expect(topicName(t, "arrival.unknown")).toBe("arrival.unknown");
  });
});
