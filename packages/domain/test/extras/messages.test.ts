import { describe, expect, it } from "vitest";
import {
  requestChannelUrl,
  requestSubject,
  requestText,
  type RequestMessageInput,
} from "../../src/extras/messages.js";

/** Prefilled extras messages (spec 026 T053, FR-013). Fictional data only. */
const INPUT: RequestMessageInput = {
  language: "es",
  houseName: "Casa Colibrí",
  extraName: "Limpieza extra",
  date: "2026-12-12",
  time: "10:00",
  quantity: 1,
  note: "Después de las 9, por favor.",
  guestName: "Ana",
};
const CODES = ["846251", "PalmeraAzul77"];

describe("requestText", () => {
  it("names the house, the extra, the date, the time and the note in Spanish", () => {
    expect(requestText(INPUT, CODES)).toBe(
      [
        "Hola, soy Ana, huésped de Casa Colibrí.",
        "",
        "Quisiera pedir: Limpieza extra.",
        "Fecha: sábado, 12 de diciembre de 2026",
        "Hora: 10:00",
        "Nota: Después de las 9, por favor.",
        "",
        "Lo pedí desde la guía de la casa.",
      ].join("\n"),
    );
  });

  it("writes English, the quantity, and no guest name when there is none", () => {
    const text = requestText(
      {
        ...INPUT,
        language: "en",
        quantity: 2,
        guestName: null,
        date: null,
        time: null,
        note: null,
      },
      CODES,
    );
    expect(text).toBe(
      [
        "Hi, I'm writing from Casa Colibrí.",
        "",
        "I'd like to request: Limpieza extra.",
        "Quantity: 2",
        "",
        "I requested it from the house guide.",
      ].join("\n"),
    );
  });

  it("leaves out a note that holds a stored code", () => {
    const text = requestText({ ...INPUT, note: "La caja es 84-62-51, ¿cierto?" }, CODES);
    expect(text).toContain("Nota: (nota con un código, no incluida)");
    expect(text).not.toContain("84-62-51");
    expect(requestText({ ...INPUT, language: "en", note: "pw PalmeraAzul77" }, CODES)).toContain(
      "Note: (a note with a code, not included)",
    );
  });
});

describe("requestChannelUrl", () => {
  const contact = { whatsapp: "50688887777", email: "host@example.com" };

  it("opens wa.me with the text, and an email with subject and body", () => {
    const whatsapp = requestChannelUrl("whatsapp", contact, INPUT, CODES)!;
    expect(whatsapp.startsWith("https://wa.me/50688887777?text=")).toBe(true);
    expect(decodeURIComponent(whatsapp.split("text=")[1]!)).toBe(requestText(INPUT, CODES));
    const email = new URL(requestChannelUrl("email", contact, INPUT, CODES)!);
    expect(email.protocol).toBe("mailto:");
    expect(email.pathname).toBe("host@example.com");
    expect(email.searchParams.get("subject")).toBe("Pedido: Limpieza extra · Casa Colibrí");
    expect(requestSubject({ ...INPUT, language: "en" })).toBe(
      "Request: Limpieza extra · Casa Colibrí",
    );
    expect(email.searchParams.get("body")).toBe(requestText(INPUT, CODES));
  });

  it("returns null for a channel with no value, and never carries a code or a stay link", () => {
    expect(requestChannelUrl("email", { whatsapp: "50688887777", email: null }, INPUT, CODES)).toBe(
      null,
    );
    const url = requestChannelUrl("whatsapp", contact, { ...INPUT, note: "846251" }, CODES)!;
    expect(decodeURIComponent(url)).not.toContain("846251");
    expect(decodeURIComponent(url)).not.toMatch(/\/s\/|\/g\//);
  });
});
