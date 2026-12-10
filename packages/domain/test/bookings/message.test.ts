import { describe, expect, expectTypeOf, it } from "vitest";
import {
  bookingMessage,
  bookingWhatsAppUrl,
  type BookingMessageFacts,
} from "../../src/bookings/message.js";

const FACTS: BookingMessageFacts = {
  businessName: "Soda La Choza",
  date: "2026-12-12",
  time: "19:30",
  partySize: 4,
  note: "Mesa afuera",
  code: "LF-7K3Q-2M9P",
  link: "https://portal.example/r/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
};

describe("bookingMessage (spec 030 FR-007, research D13)", () => {
  it("writes the Spanish message with every fact the business asks for", () => {
    expect(bookingMessage("es", FACTS)).toBe(
      [
        "Hola, Soda La Choza. Quiero reservar con Guidesk Benefits.",
        "",
        "Fecha: sábado, 12 de diciembre de 2026",
        "Hora: 19:30",
        "Personas: 4",
        "Nota: Mesa afuera",
        "",
        "Código: LF-7K3Q-2M9P",
        `Para confirmar o responder: ${FACTS.link}`,
      ].join("\n"),
    );
  });

  it("writes the English message, leaving out what the business doesn't ask", () => {
    const text = bookingMessage("en", { ...FACTS, time: null, partySize: null, note: null });
    expect(text).toBe(
      [
        "Hi, Soda La Choza. I'd like to book with Guidesk Benefits.",
        "",
        "Date: Saturday, December 12, 2026",
        "",
        "Code: LF-7K3Q-2M9P",
        `To confirm or answer: ${FACTS.link}`,
      ].join("\n"),
    );
  });

  it("has no field for the guest, the stay, the house or the guide (SC-003, AC-SEC-006)", () => {
    const keys = ["businessName", "date", "time", "partySize", "note", "code", "link"] as const;
    // Checked where tests are type-checked (editors); the proxy below runs in CI.
    expectTypeOf<keyof BookingMessageFacts>().toEqualTypeOf<(typeof keys)[number]>();
    const read = new Set<PropertyKey>();
    const watched = new Proxy(
      { ...FACTS, guestName: "Ana", publicId: "abc", stayId: "s1", houseName: "Casa" },
      { get: (target, key, receiver) => (read.add(key), Reflect.get(target, key, receiver)) },
    );
    bookingMessage("es", watched);
    bookingMessage("en", watched);
    expect([...read].filter((key) => !(keys as readonly PropertyKey[]).includes(key))).toEqual([]);
    for (const language of ["es", "en"] as const) {
      const text = bookingMessage(language, FACTS);
      expect(text).not.toContain("/g/");
      expect(text).not.toMatch(/guide\.|guia\./i);
    }
  });

  it("wraps the text in a wa.me link to the business's number", () => {
    const text = bookingMessage("es", FACTS);
    const url = bookingWhatsAppUrl("50688887777", text);
    const prefix = "https://wa.me/50688887777?text=";
    expect(url.startsWith(prefix)).toBe(true);
    expect(url).not.toContain(" ");
    expect(decodeURIComponent(url.slice(prefix.length))).toBe(text);
  });
});
