import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GuestExtra, GuestExtras } from "@guidesk/contracts";
import {
  channelTarget,
  pendingLabel,
  requestCard,
  type ExtraRequest,
} from "../src/client/requests.js";
import { fixtureExtras, fixtureGuide } from "../src/fixtures/guide.js";
import { translator } from "../src/i18n.js";
import { ExtraPage, ExtrasPage, extrasTexts } from "../src/pages/extras-pages.js";
import { HomePage } from "../src/pages/guide-pages.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";
import { FIXED_ICONS } from "../src/assets.js";

/**
 * Extras pages (feature 008 T011, T013; spec 026 T054): the list with prices or "Free", "Offered by
 * your host", the payment line and «Pedir»; the channel buttons and the no-channel state; one extra with its rules and a form the page script shows only to a stay's
 * guest; host text as text; the home tile only with visible extras; and the script's texts for
 * every status, reason, rule, and error. Synthetic data only.
 */
const assets = {
  script: "/a.js",
  style: "/a.css",
  chatScript: "/c.js",
  chatStyle: "/c.css",
  tvStyle: "/assets/tv.test.css",
  whiteLogo: "/assets/logo-white.test.svg",
  icons: FIXED_ICONS,
  publicDir: "/tmp",
};

function input(language: "es" | "en", extras: GuestExtras) {
  return {
    t: translator(language),
    locale: language,
    assets,
    guide: fixtureGuide(FIXTURE_PUBLIC_ID, language)!,
    extras,
  };
}

const hostile: GuestExtra = {
  id: "00000000-0000-4000-8000-0000000000e9",
  name: '<img src=x onerror="alert(1)">Tour',
  description: '<script>alert(1)</script> <a href="https://evil.example">x</a>',
  language: "es",
  price: 12.5,
  currency: "USD",
  leadTimeHours: 1,
  needsDate: true,
  needsTime: true,
  dateRange: "stay",
  weekdays: [1, 3, 5],
  maxPerStay: 3,
  turnover: null,
  image: null,
};

const textsOf = (html: string): Record<string, string> => {
  const match = /<script type="application\/json" id="guest-texts">(.*?)<\/script>/.exec(html);
  return JSON.parse(match![1]!) as Record<string, string>;
};

describe("Extras list (feature 008 US2, FR-007)", () => {
  it("lists names, prices or Free, a short description, and Offered by your host", () => {
    const extras = fixtureExtras(FIXTURE_PUBLIC_ID, "es")!;
    const html = renderToString(<ExtrasPage {...input("es", extras)} />);
    expect(html).toContain('data-extras-page="list"');
    expect(html).toContain("Recogida en el aeropuerto");
    expect(html).toMatch(/USD\s85/);
    expect(html).toContain("Gratis");
    expect(html).toMatch(/₡\s?15\s?000/);
    expect(html.split("Ofrecido por tu anfitrión").length - 1).toBe(extras.extras.length);
    // Spec 026 FR-012: payment is settled with the host; «Pedir» leads to the extra's sheet.
    expect(html).toContain(
      "El pago se coordina directo con tu anfitrión. Guidesk no cobra los extras.",
    );
    expect(html).toMatch(
      new RegExp(
        `<a class="button-secondary extra-ask" href="/g/${FIXTURE_PUBLIC_ID}/es/extras/00000000-0000-4000-8000-0000000000e1#pedir" hidden="">Pedir</a>`,
      ),
    );
    // FR-014: outside a stay the page says when they can be requested (the script hides it).
    expect(html).toContain("Podrás pedirlos durante tu estadía.");
    expect(html).toContain(
      `href="/g/${FIXTURE_PUBLIC_ID}/es/extras/00000000-0000-4000-8000-0000000000e1"`,
    );
    // Spec 036b FR-028 (G-15): one link opens each card, stretched over it, photo included.
    const cards = html
      .split('<li class="card extra">')
      .slice(1)
      .map((card) => card.slice(0, card.indexOf("</li>")));
    expect(cards).toHaveLength(extras.extras.length);
    for (const card of cards) {
      expect(card.match(/<a class="card-link" href="[^"]+">/g)).toHaveLength(1);
      expect(card.match(/<a /g)).toHaveLength(2);
    }
    // The stay's requests are filled by the script, never rendered in cached HTML.
    expect(html).toMatch(/<section[^>]*data-extra-requests="true"[^>]*hidden=""/);
    // Spec 030 FR-016: the list merges the stay's requests and bookings (UI plan G7).
    expect(html).toContain(
      '<h2 id="extra-requests-title" class="subtitle">Mis pedidos y reservas</h2>',
    );
    expect(html).toContain('"benefits.booking.status.proposed":"Propuesta: {time}"');
    const english = renderToString(<ExtrasPage {...input("en", extras)} />);
    expect(english).toContain(
      '<h2 id="extra-requests-title" class="subtitle">My requests and bookings</h2>',
    );
  });

  it("shortens long descriptions and says when there are none", () => {
    const long = { ...hostile, name: "Tour", description: `${"palabra ".repeat(40)}final` };
    const html = renderToString(<ExtrasPage {...input("es", { extras: [long] })} />);
    expect(html).toContain("…");
    expect(html).not.toContain("final");
    const empty = renderToString(<ExtrasPage {...input("en", { extras: [] })} />);
    expect(empty).toContain("There are no extra services for now.");
  });
});

describe("One extra (feature 008 US2, FR-008, FR-010, FR-014)", () => {
  it("renders host text as text, its rules, and the request form hidden behind the stay note", () => {
    const html = renderToString(
      <ExtraPage {...input("en", { extras: [hostile] })} extra={hostile} />,
    );
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain('onerror="alert');
    expect(html).not.toContain('href="https://evil.example"');
    expect(html).toContain("&lt;script&gt;");
    // A Spanish-only extra on the English page says so and marks the language.
    expect(html).toContain("Text available in Spanish only.");
    expect(html).toMatch(/<h1[^>]*lang="es"/);
    expect(html).toContain("For a day of your stay.");
    expect(html).toContain("Only on Monday, Wednesday, and Friday.");
    // The extra's own requests only: no bookings here (spec 030 FR-016).
    expect(html).toContain('<h2 id="extra-requests-title" class="subtitle">My requests</h2>');
    expect(html).toContain("Request it at least 1 hour ahead.");
    expect(html).toContain("Up to 3 per stay.");
    expect(html).toContain("$12.50");
    // Without a stay session: the note on how to request, no visible form.
    expect(html).toContain("To request it, open the guide from the stay link your host sent you.");
    expect(html).toMatch(/<form[^>]*data-request-form="true"[^>]*hidden=""/);
    // Labelled fields, the note's hint tied to it, and a live region for errors.
    expect(html).toMatch(/<label[^>]*for="extra-date"/);
    expect(html).toMatch(/<input[^>]*id="extra-date"[^>]*type="date"[^>]*required/);
    expect(html).toMatch(/<label[^>]*for="extra-time"/);
    expect(html).toMatch(/<input[^>]*id="extra-quantity"[^>]*max="3"/);
    expect(html).toMatch(/<textarea[^>]*maxLength="300"[^>]*aria-describedby="extra-note-hint"/i);
    expect(html).toContain("Don&#x27;t include phone numbers, emails, or documents.");
    expect(html).toMatch(/role="alert"[^>]*data-request-error/);
    expect(html).toContain('data-lead="1"');
  });

  it("asks only for what the extra needs: no date for late checkout, no quantity for one", () => {
    const late = fixtureExtras(FIXTURE_PUBLIC_ID, "es")!.extras[2]!;
    const html = renderToString(<ExtraPage {...input("es", { extras: [late] })} extra={late} />);
    expect(html).not.toContain('id="extra-date"');
    expect(html).not.toContain('id="extra-time"');
    expect(html).not.toContain('id="extra-quantity"');
    expect(html).toContain("Para el día de tu salida, si nadie llega a la casa ese día.");
    expect(html).toContain("Pídelo con al menos 12 horas de anticipación.");
    expect(html).toContain("Uno por estadía.");
  });

  it("gives the script a text for every status, reason, rule, and error in both languages", () => {
    for (const language of ["es", "en"] as const) {
      const texts = extrasTexts(translator(language));
      for (const status of [
        "waiting",
        "confirmed",
        "declined",
        "cancelled",
        "host_cancelled",
        "expired",
      ]) {
        expect(texts[`extras.status.${status}`]).toBeTruthy();
      }
      for (const reason of ["unavailable", "fully_booked", "too_late", "other", "stay"]) {
        expect(texts[`extras.reasons.${reason}`]).toBeTruthy();
      }
      // Spec 026: the request sheet's «Pedir» and «Cerrar» are drawn by the script.
      for (const key of ["extras.ask", "extras.close", "extras.reopen.whatsapp"]) {
        expect(texts[key], key).toBeTruthy();
      }
      for (const rule of [
        "quantity",
        "needs_date",
        "needs_time",
        "date_range",
        "weekday",
        "lead_time",
        "max_per_stay",
        "turnover",
      ]) {
        expect(texts[`extras.rules.${rule}`]).toBeTruthy();
      }
      for (const blocked of ["no_session", "ended", "verify"]) {
        expect(texts[`extras.blocked.${blocked}`]).toBeTruthy();
      }
      expect(texts["extras.rules.lead_time"]).toContain("{hours}");
      expect(texts["verify.title"]).toBeTruthy();
      for (const value of Object.values(texts)) expect(value).not.toMatch(/^extras\./);
    }
    const texts = extrasTexts(translator("es"));
    expect(texts["extras.status.waiting"]).toBe("Pendiente");
    expect(texts["extras.status.confirmed"]).toBe("Aprobado");
    expect(texts["extras.status.declined"]).toBe("Rechazado");
    expect(texts["extras.reopen.whatsapp"]).toBe("Abrir WhatsApp de nuevo");
    expect(texts["extras.statusNote.declined"]).toBe("No se cobró nada.");
    // Spec 039: where the request's result would show, on the public example guide.
    expect(texts["extras.errors.example_stay"]).toBe("En la guía de ejemplo no se envían pedidos.");
    expect(extrasTexts(translator("en"))["extras.errors.example_stay"]).toBe(
      "The example guide doesn't send requests.",
    );
  });
});

describe("What you can request, then «Mis pedidos y reservas» (V1 FD 9)", () => {
  it("lists the extras before the stay's orders, with the pending link hidden until counted", () => {
    const html = renderToString(
      <ExtrasPage {...input("es", fixtureExtras(FIXTURE_PUBLIC_ID, "es")!)} />,
    );
    expect(html.indexOf('<ul class="extras">')).toBeGreaterThan(0);
    expect(html.indexOf('<ul class="extras">')).toBeLessThan(html.indexOf("data-extra-requests"));
    expect(html).toMatch(
      /<p data-extras-pending="(true)?" hidden=""><a class="row-link" href="#extra-requests-title">/,
    );
    expect(html).toContain('id="extra-requests-title"');
  });

  it("counts the requests and bookings that still wait for an answer", () => {
    const label = (language: "es" | "en", requests: string[], bookings: string[]) => {
      const texts = extrasTexts(translator(language));
      return pendingLabel(
        requests.map((status) => ({ status })) as ExtraRequest[],
        bookings.map((status) => ({ status })),
        (key, values) => (texts[key] ?? "").replace("{count}", String(values?.count)),
      );
    };
    expect(label("es", ["waiting", "confirmed"], ["cancelled"])).toBe("1 pedido pendiente");
    expect(label("es", ["waiting", "waiting"], [])).toBe("2 pedidos pendientes");
    expect(label("es", [], ["pending"])).toBe("1 reserva pendiente");
    expect(label("es", [], ["pending", "proposed"])).toBe("2 reservas pendientes");
    expect(label("es", ["waiting"], ["proposed"])).toContain("2");
    expect(label("en", ["waiting"], [])).toBe("1 pending request");
    expect(label("es", ["confirmed", "declined"], ["confirmed"])).toBe("");
  });
});

describe("A request's card (spec 025 FR-011)", () => {
  const confirmed: ExtraRequest = {
    id: "00000000-0000-4000-8000-0000000000a1",
    extraId: "00000000-0000-4000-8000-0000000000e1",
    name: "Airport pickup",
    price: 85,
    currency: "USD",
    requestedDate: "2026-12-20",
    requestedTime: "10:00",
    quantity: 1,
    status: "confirmed",
    reasonCode: null,
    reasonText: null,
    channel: "whatsapp",
    channelUrl: null,
    createdAt: "2026-12-10T15:00:00.000Z",
  };
  const payment = {
    es: ["Pagar", "Pagado", "Reembolsado", "Referencia del pago", "página de pago"],
    en: ["Pay ", "Paid", "Refunded", "Payment reference", "payment page"],
  };

  it("shows a confirmed request's status with no pay button or payment text, in both languages", () => {
    for (const language of ["es", "en"] as const) {
      const t = translator(language);
      const texts = extrasTexts(t);
      const card = requestCard(confirmed, true, (key) => texts[key] ?? "");
      // Its status only: no reason, no note, no Cancel, and no payment part or Pay button.
      expect(card).toEqual({
        status: t("extras.status.confirmed"),
        reason: "",
        note: "",
        cancellable: false,
        reopen: null,
      });
      expect(Object.keys(texts).filter((key) => /payment|payable/.test(key))).toEqual([]);
      const extra = fixtureExtras(FIXTURE_PUBLIC_ID, language)!.extras[0]!;
      const page = renderToString(
        <ExtraPage {...input(language, { extras: [extra] })} extra={extra} />,
      );
      expect(page).not.toContain("extras.payment");
      for (const words of payment[language]) {
        expect(JSON.stringify(texts), words).not.toContain(words);
        expect(page, words).not.toContain(words);
      }
    }
    const texts = extrasTexts(translator("en"));
    expect(requestCard(confirmed, true, (key) => texts[key] ?? "").status).toBe("Approved");
  });

  it("lets the guest cancel only a waiting request, and gives the host's reason", () => {
    const texts = extrasTexts(translator("es"));
    const text = (key: string) => texts[key] ?? "";
    const wa = "https://wa.me/50688887777?text=Hola";
    expect(requestCard({ ...confirmed, status: "waiting", channelUrl: wa }, true, text)).toEqual({
      status: "Pendiente",
      reason: "",
      note: "Todavía no se ha cobrado nada.",
      cancellable: true,
      reopen: { href: wa, label: "Abrir WhatsApp de nuevo" },
    });
    expect(requestCard({ ...confirmed, status: "waiting" }, false, text).cancellable).toBe(false);
    const declined = { ...confirmed, status: "declined", reasonCode: "fully_booked" };
    expect(
      requestCard({ ...declined, reasonText: "Lo siento.", channelUrl: wa }, true, text),
    ).toEqual({
      status: "Rechazado",
      reason: "Ya no hay cupo. Lo siento.",
      note: "No se cobró nada.",
      cancellable: false,
      reopen: null,
    });
  });

  it("reopens only the API's WhatsApp or email links (FR-013)", () => {
    const text = (key: string) => extrasTexts(translator("en"))[key] ?? "";
    const waiting = { ...confirmed, status: "waiting" };
    const email = requestCard(
      { ...waiting, channel: "email", channelUrl: "mailto:host@example.com?subject=x" },
      true,
      text,
    );
    expect(email.reopen).toEqual({
      href: "mailto:host@example.com?subject=x",
      label: "Open the email again",
    });
    // US3 by email: after the save, the page goes to the API's mailto: link.
    expect(
      channelTarget({
        ...waiting,
        channel: "email",
        channelUrl: "mailto:host@example.com?subject=x",
      }),
    ).toBe("mailto:host@example.com?subject=x");
    expect(channelTarget({ ...waiting, channelUrl: "javascript:alert(1)" })).toBe(null);
    expect(channelTarget({ ...waiting, channel: "email", channelUrl: "https://wa.me/1" })).toBe(
      null,
    );
    expect(requestCard({ ...waiting, channelUrl: "https://evil.example" }, true, text).reopen).toBe(
      null,
    );
  });
});

describe("Request channels on an extra's page (spec 026 FR-012, FR-013, FR-024)", () => {
  const extra = () => fixtureExtras(FIXTURE_PUBLIC_ID, "es")!.extras[0]!;
  const page = (extrasChannels: { whatsapp: boolean; email: boolean }) => {
    const base = input("es", { extras: [extra()] });
    const guide = { ...base.guide, extrasChannels };
    return renderToString(<ExtraPage {...base} guide={guide} extra={extra()} />);
  };

  it("offers one button per channel the host turned on, WhatsApp in its own style", () => {
    const both = page({ whatsapp: true, email: true });
    expect(both).toContain(
      "El pago se coordina directo con tu anfitrión. Guidesk no cobra los extras.",
    );
    expect(both).toMatch(
      /<button type="submit" class="button-whatsapp" value="whatsapp" name="channel"><svg [^>]*class="whatsapp-glyph">.*?<\/svg>Pedir por WhatsApp<\/button>/,
    );
    expect(both).toMatch(
      /<button type="submit" class="button-secondary" value="email" name="channel">Pedir por correo<\/button>/,
    );
    // The page never carries the host's number or email: the API builds the link after saving.
    expect(both).not.toContain("50688887777");
    expect(both).not.toContain("anfitrion@example.com");
    const whatsappOnly = page({ whatsapp: true, email: false });
    expect(whatsappOnly).toContain('value="whatsapp"');
    expect(whatsappOnly).not.toContain('value="email"');
  });

  it("says the host has not turned requests on, with no form, when there is no channel", () => {
    const none = page({ whatsapp: false, email: false });
    expect(none).toContain("Tu anfitrión aún no activó los pedidos.");
    expect(none).not.toContain("data-request-form");
    const base = input("es", fixtureExtras(FIXTURE_PUBLIC_ID, "es")!);
    const list = renderToString(
      <ExtrasPage
        {...base}
        guide={{ ...base.guide, extrasChannels: { whatsapp: false, email: false } }}
      />,
    );
    expect(list).toContain("Tu anfitrión aún no activó los pedidos.");
    expect(list).not.toContain("extra-ask");
  });
});

describe("Extras through the router (feature 008 research R6)", () => {
  it("serves the list and a detail, redirects unknown extras, and shows the home tile", async () => {
    const handle = fixtureHandler();
    const list = await handle(get(`/g/${FIXTURE_PUBLIC_ID}/en/extras`));
    expect(list.status).toBe(200);
    expect(list.headers.get("cache-control")).toBe("private, no-store");
    const listHtml = await list.text();
    expect(listHtml).toContain("Airport pickup");
    expect(textsOf(listHtml)["extras.status.waiting"]).toBe("Pending");
    const detail = await handle(
      get(`/g/${FIXTURE_PUBLIC_ID}/en/extras/00000000-0000-4000-8000-0000000000e1`),
    );
    expect(detail.status).toBe(200);
    expect(await detail.text()).toContain('data-extra-id="00000000-0000-4000-8000-0000000000e1"');
    for (const missing of ["00000000-0000-4000-8000-0000000000ff", "not-a-uuid"]) {
      const response = await handle(get(`/g/${FIXTURE_PUBLIC_ID}/en/extras/${missing}`));
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/en/extras`);
    }
    const home = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(home).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/extras"`);
    expect(home).toContain("Servicios extra");
  });

  it("has no Extras tile when the property has no visible extras", () => {
    const guide = { ...fixtureGuide(FIXTURE_PUBLIC_ID, "es")!, extras: { visible: false } };
    const html = renderToString(
      <HomePage t={translator("es")} locale="es" assets={assets} guide={guide} />,
    );
    expect(html).not.toContain("/extras");
    expect(html).not.toContain("Servicios extra");
  });
});
