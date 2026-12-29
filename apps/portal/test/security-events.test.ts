import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { SECURITY_EVENT_TYPES } from "@guidesk/domain";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import type { SecurityEventView } from "@guidesk/contracts";
import {
  eventActor,
  eventName,
  eventTitle,
  groupEvents,
  outcomeName,
  recentMoment,
} from "../lib/security-events";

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

// Spec 046 FR-C18, FR-C22: what Guidesk support did reads as Guidesk, with the entry's reason.
describe("support entries in the owner's log", () => {
  const t = createTranslator({
    locale: "es",
    messages: es,
    namespace: "settings.log",
  }) as unknown as Translate;
  const event = (type: string, metadata: Record<string, unknown>, extra = {}) =>
    ({
      id: "e1",
      type,
      outcome: "success",
      occurredAt: "2026-12-28T15:00:00.000Z",
      actor: null,
      approxLocation: null,
      userAgentFamily: null,
      metadata,
      ...extra,
    }) as SecurityEventView;

  it("names the entry with its reason, and the end with or without changes", () => {
    const access = { supportAccessId: "a1" };
    expect(eventTitle(t, event("support.access_opened", access, { supportReason: "Fotos" }))).toBe(
      "Guidesk entró a tu cuenta para darte soporte: «Fotos»",
    );
    expect(eventTitle(t, event("support.access_opened", access))).toBe(
      "Guidesk entró a tu cuenta para darte soporte",
    );
    expect(eventTitle(t, event("support.access_ended", { ...access, changed: true }))).toBe(
      "Guidesk salió de tu cuenta e hizo cambios",
    );
    expect(eventTitle(t, event("support.access_ended", { ...access, changed: false }))).toBe(
      "Guidesk salió de tu cuenta",
    );
    expect(eventTitle(t, event("passkey.added", {}))).toBe(eventName(t, "passkey.added"));
  });

  it("shows Guidesk, never a person, for anything done in a support access", () => {
    expect(eventActor(t, event("restricted_value.replaced", { supportAccessId: "a1" }))).toBe(
      "Guidesk",
    );
    expect(eventActor(t, event("restricted_value.replaced", {}))).toBe(t("unknownActor"));
  });
});

// Founder, 2026-12-16: Seguridad shows the last entries, equal ones in a row as one.
describe("equal entries in a row", () => {
  const entry = (
    id: string,
    type: string,
    email: string | null = "ana@example.com",
    outcome = "success",
  ) =>
    ({
      id,
      type,
      outcome,
      occurredAt: `2026-12-16T10:0${id}:00.000Z`,
      actor: email ? { name: null, email } : null,
    }) as unknown as SecurityEventView;
  const shape = (events: SecurityEventView[], hasMore = false) =>
    groupEvents(events, hasMore).map(({ event, count, orMore }) => [event.id, count, orMore]);

  it("become one with the most recent time and a count", () => {
    expect(
      shape([
        entry("5", "billing.card_added"),
        entry("4", "guide.stay_link_copied"),
        entry("3", "guide.stay_link_copied"),
        entry("2", "billing.card_added"),
      ]),
    ).toEqual([
      ["5", 1, false],
      ["4", 2, false],
      ["2", 1, false],
    ]);
  });

  it("stay apart when someone else did it or the outcome changed", () => {
    expect(
      shape([
        entry("5", "signin.failed", null),
        entry("4", "signin.failed"),
        entry("3", "signin.failed", "ana@example.com", "denied"),
      ]),
    ).toHaveLength(3);
  });

  it("say «or more» only for the last group when the log goes on", () => {
    expect(shape([entry("2", "signin.failed"), entry("1", "stay.added_manually")], true)).toEqual([
      ["2", 1, false],
      ["1", 1, true],
    ]);
    expect(shape([], true)).toEqual([]);
  });
});

describe("when an entry of the short list happened", () => {
  const now = new Date(2026, 11, 16, 12, 0);
  const at = (...parts: [number, number, number, number, number]) =>
    new Date(...parts).toISOString();

  it("says today, or the day, with the year only when it is another one", () => {
    expect(recentMoment("es", at(2026, 11, 16, 8, 16), now)).toBe("Hoy, 08:16");
    expect(recentMoment("es", at(2026, 11, 14, 18, 43), now)).toBe("14 dic, 18:43");
    expect(recentMoment("es", at(2025, 11, 14, 18, 43), now)).toBe("14 dic 2025, 18:43");
    expect(recentMoment("en", at(2026, 11, 16, 8, 16), now)).toMatch(/^Today, 8:16/);
  });
});
