import { describe, expect, it } from "vitest";
import { emergencyCalls, handoffAction } from "../src/client/handoff.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";

/**
 * The chat's entry on guide pages (feature 005 US1, T016): an Ask button hidden until the page
 * script runs, pointing at the chat's own script and styles, and the chat texts in the page's
 * JSON data block with their placeholders left for the script.
 */
async function page(path: string): Promise<string> {
  return (await fixtureHandler()(get(path))).text();
}

function texts(html: string): Record<string, string> {
  const match = /<script type="application\/json" id="guest-texts">([^<]*)<\/script>/.exec(html);
  return JSON.parse(match?.[1] ?? "{}") as Record<string, string>;
}

describe("chat entry (feature 005 FR-001, FR-002)", () => {
  it("adds hidden Chat buttons to every guide page, loading the chat only on demand", async () => {
    for (const path of [`/g/${FIXTURE_PUBLIC_ID}/es`, `/g/${FIXTURE_PUBLIC_ID}/es/emergency`]) {
      const html = await page(path);
      // Feature 023: the last tab of the tab bar, icon above the label; spec 036b FR-008: the same
      // button in the top bar's destinations, which show from 1024 px.
      expect(html).toMatch(
        /<button type="button" class="tab tab-ask" hidden="" data-ask="" data-chat-script="\/assets\/chat.test.js" data-chat-style="\/assets\/chat.test.css"><svg[^>]*aria-hidden="true".*?<\/svg><span data-label="Chat">Chat<\/span><\/button><\/nav>/,
      );
      expect(html).toMatch(
        /<nav class="topnav" aria-label="Secciones de la guía">.*?<button type="button" class="topnav-link topnav-link-ask" hidden="" data-ask=""[^>]*><svg[^>]*aria-hidden="true".*?<\/svg><span data-label="Chat">Chat<\/span><\/button><\/nav>/,
      );
      expect(html).not.toContain('id="ask"');
      // Only the page script loads up front; the chat's files are not linked.
      expect(html).not.toContain('src="/assets/chat.test.js"');
      expect(html).not.toContain('href="/assets/chat.test.css"');
    }
  });

  it("has no Chat button outside a guide", async () => {
    expect(await page("/")).not.toContain("data-ask");
    expect(await page("/g/aaaaaaaaaaaaaaaaaaaaaaaaaa/es")).not.toContain("data-ask");
  });

  it("ships the chat texts in the page data, in the page's language", async () => {
    const es = texts(await page(`/g/${FIXTURE_PUBLIC_ID}/es`));
    expect(es["chat.title"]).toBe("Pregunta sobre {property}");
    expect(es["chat.intro"]).toContain("{host}");
    expect(es["chat.introPlatform"]).toContain("plataforma de tu reserva");
    expect(es["chat.paused"]).toContain("{minutes}");
    expect(es["chat.suggestions.checkout"]).toBe("¿A qué hora es la salida?");
    const en = texts(await page(`/g/${FIXTURE_PUBLIC_ID}/en`));
    expect(en["chat.send"]).toBe("Send");
    expect(en["chat.counter"]).toBe("{count} of 2,000 characters");
  });
});

describe("the chat's hand-off card (spec 026 T074, research R3)", () => {
  const none = { whatsapp: null, email: null };

  it("opens the platform where the guest booked", () => {
    expect(handoffAction("airbnb", none)).toEqual({
      kind: "platform",
      name: "Airbnb",
      url: "https://www.airbnb.com/guest/messages",
    });
    expect(handoffAction("booking", none)).toMatchObject({
      name: "Booking.com",
      url: "https://secure.booking.com/mytrips.html",
    });
    expect(handoffAction("vrbo", none)).toMatchObject({
      name: "Vrbo",
      url: "https://www.vrbo.com/trips",
    });
  });

  it("shows the host's WhatsApp, else email, for a direct stay; nothing outside a stay", () => {
    const both = { whatsapp: "50688887777", email: "pedidos@example.com" };
    expect(handoffAction("direct", both)).toEqual({
      kind: "whatsapp",
      url: "https://wa.me/50688887777",
    });
    expect(handoffAction("direct", { whatsapp: null, email: both.email })).toEqual({
      kind: "email",
      url: "mailto:pedidos@example.com",
    });
    expect(handoffAction("direct", none)).toEqual({ kind: "none" });
    expect(handoffAction(null, both)).toBeNull();
  });

  it("keeps the links to digits and an encoded address", () => {
    expect(handoffAction("direct", { whatsapp: "+506 8888-7777", email: null })).toEqual({
      kind: "whatsapp",
      url: "https://wa.me/50688887777",
    });
    expect(handoffAction("direct", { whatsapp: null, email: "a b?c@example.com" })).toEqual({
      kind: "email",
      url: "mailto:a%20b%3Fc@example.com",
    });
    expect(handoffAction("direct", { whatsapp: null, email: '"a@b"@example.com' })).toEqual({
      kind: "email",
      url: "mailto:%22a%40b%22@example.com",
    });
  });

  it("calls the emergency number first, then the host's urgent phone (spec 026 US5 scenario 4)", () => {
    expect(emergencyCalls("911", "50687776666")).toEqual([
      { key: "chat.call", href: "tel:911" },
      { key: "emergency.callHost", href: "tel:+50687776666" },
    ]);
    // Without a local number the host's phone still shows; without either, no call.
    expect(emergencyCalls(null, "50687776666")).toEqual([
      { key: "emergency.callHost", href: "tel:+50687776666" },
    ]);
    expect(emergencyCalls("112", null)).toEqual([{ key: "chat.call", href: "tel:112" }]);
    expect(emergencyCalls(null, null)).toEqual([]);
  });

  it("ships the card's texts", async () => {
    const es = texts(await page(`/g/${FIXTURE_PUBLIC_ID}/es`));
    expect(es["chat.handoff.open"]).toBe("Abrir {channel}");
    expect(es["chat.handoff.note"]).toBe(
      "Tu pregunta le llega a tu anfitrión para que complete la guía.",
    );
    const en = texts(await page(`/g/${FIXTURE_PUBLIC_ID}/en`));
    expect(en["chat.handoff.whatsapp"]).toBe("Message on WhatsApp");
    expect(en["chat.handoff.email"]).toBe("Send an email");
    expect(es["chat.call"]).toBe("Llamar al {number}");
    expect(es["emergency.callHost"]).toBe("Llamar a tu anfitrión");
    // A revealed code's Copiar names its field: «Copiar Código de la caja» (WCAG 2.4.6).
    expect(es["copy.field"]).toBe("Copiar {field}");
    expect(en["copy.field"]).toBe("Copy {field}");
    expect(en["emergency.callHost"]).toBe("Call your host");
  });
});
