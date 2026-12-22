import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GuestBenefitsBusiness } from "@guidesk/contracts";
import { BOOKING_ERRORS, bookingErrorText } from "../src/client/bookings.js";
import { BOOKING_PAGE_DAYS } from "../src/components/booking.js";
import { fixtureBenefitsBusiness, fixtureGuide } from "../src/fixtures/guide.js";
import { BusinessPage } from "../src/pages/benefits-pages.js";
import { BookingPage } from "../src/pages/booking-page.js";
import { translator } from "../src/i18n.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";
import { FIXED_ICONS } from "../src/assets.js";

/**
 * Spec 030 US1 on the guest guide (T020): the business page's booking section, the booking page
 * without script, its refusals after a form post, and the form's CSP. The page is the property
 * link's view; the stay link's script narrows it (client-bookings tests, the bookings e2e).
 */
const t = translator("es");
const base = `/g/${FIXTURE_PUBLIC_ID}/es`;
/** The fixture's food business, which takes bookings with the time and the party. */
const SODA = "00000000-0000-4000-8000-0000000000b1";
/** The fixture's souvenir shop, which takes none. */
const SHOP = "00000000-0000-4000-8000-0000000000b3";
const WHATSAPP_FORM = "form-action 'self' https://wa.me https://api.whatsapp.com";
const assets = {
  script: "/assets/guide.test.js",
  style: "/assets/guide.test.css",
  chatScript: "/assets/chat.test.js",
  chatStyle: "/assets/chat.test.css",
  tvStyle: "/assets/tv.test.css",
  whiteLogo: "/assets/logo-white.test.svg",
  icons: FIXED_ICONS,
  publicDir: "/tmp",
};

async function page(path: string) {
  const response = await fixtureHandler()(get(path));
  return { response, html: await response.text() };
}

type Booking = NonNullable<GuestBenefitsBusiness["booking"]>;

function bookingPage(booking: Booking, error: string | null = null, until: string | null = null) {
  const business = fixtureBenefitsBusiness(FIXTURE_PUBLIC_ID, SODA, "es")!;
  return renderToString(
    <BookingPage
      t={t}
      locale="es"
      assets={assets}
      guide={fixtureGuide(FIXTURE_PUBLIC_ID, "es")!}
      mapsKey={null}
      business={{ ...business, booking }}
      error={error}
      until={until}
    />,
  );
}

const form = (html: string) =>
  /<form[^>]*data-booking-form[^>]*>(.*?)<\/form>/s.exec(html)?.[0] ?? "";
const options = (html: string, name: string) =>
  [
    ...(
      new RegExp(`<select[^>]*name="${name}"[^>]*>(.*?)</select>`, "s").exec(html)?.[1] ?? ""
    ).matchAll(/<option value="([^"]+)"/g),
  ].map((match) => match[1]);
const decode = (text: string) =>
  text.replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

describe("the booking section on G5 (FR-001, FR-002)", () => {
  it("shows «Reservar por WhatsApp» to the booking page, as a sheet with the script", async () => {
    const { response, html } = await page(`${base}/benefits/${SODA}`);
    expect(response.status).toBe(200);
    // Meta's glyph beside the label, unchanged and hidden from assistive technology (T060).
    const link =
      /<a class="button-whatsapp button-block"[^>]*><svg [^>]*aria-hidden="true"[^>]*class="whatsapp-glyph">.*?<\/svg>Reservar por WhatsApp<\/a>/.exec(
        html,
      )?.[0];
    expect(link).toContain(`href="${base}/benefits/${SODA}/book"`);
    expect(link).toContain('data-sheet="booking-sheet"');
    expect(link).toContain("data-booking-open");
    expect(html).toContain('<dialog class="sheet" id="booking-sheet"');
    expect(html).toContain("Se reserva mientras tu código vale");
    // The property link's note waits hidden for the script (SEC-01).
    expect(html).toMatch(
      /<p class="muted" data-booking-stay-only="true" hidden="">Las reservas se hacen desde el enlace/,
    );
    // The page carries the form, so its redirect to WhatsApp is allowed; the number never shows.
    expect(response.headers.get("content-security-policy")).toContain(WHATSAPP_FORM);
    // Its post carries the page's origin: the referrer goes to the guide's own origin only (D16).
    expect(response.headers.get("referrer-policy")).toBe("same-origin");
    expect(html).toContain('<meta name="referrer" content="same-origin"/>');
    expect(html).not.toMatch(/wa\.me|whatsapp\.com\/send/);
  });

  it("shows no booking where the business takes none", async () => {
    const { response, html } = await page(`${base}/benefits/${SHOP}`);
    expect(response.status).toBe(200);
    expect(html).not.toContain("Reservar por WhatsApp");
    expect(html).not.toContain("booking-sheet");
    expect(html).not.toContain("Se reserva mientras tu código vale");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'self';");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(html).toContain('<meta name="referrer" content="no-referrer"/>');
  });
});

describe("a demo business (spec 031b FR-005)", () => {
  const demo: Booking = {
    asksTime: true,
    asksParty: true,
    timeZone: "America/Costa_Rica",
    demo: true,
  };
  const disabled =
    /<button type="button" class="button-whatsapp button-block" disabled="" aria-describedby="booking-demo-note"><svg [^>]*>.*?<\/svg>Reservar por WhatsApp<\/button>/s;
  const note =
    '<p class="muted" id="booking-demo-note">Demo: las reservas por WhatsApp están desactivadas para este comercio.</p>';

  it("shows «Reservar por WhatsApp» disabled with the Demo note on G5, with no sheet or link", () => {
    const business = fixtureBenefitsBusiness(FIXTURE_PUBLIC_ID, SODA, "es")!;
    const html = renderToString(
      <BusinessPage
        t={t}
        locale="es"
        assets={assets}
        guide={fixtureGuide(FIXTURE_PUBLIC_ID, "es")!}
        mapsKey={null}
        business={{ ...business, booking: demo }}
      />,
    );
    expect(html).toMatch(disabled);
    expect(html).toContain(note);
    expect(html).not.toContain("booking-sheet");
    expect(html).not.toContain(`${SODA}/book`);
    expect(html).not.toMatch(/wa\.me|whatsapp\.com\/send/);
  });

  it("shows the note instead of the form on G9", () => {
    const html = bookingPage(demo);
    expect(html).toMatch(disabled);
    expect(html).toContain(note);
    expect(form(html)).toBe("");
  });
});

describe("G9 the booking page without script (FR-003 to FR-005, FR-009)", () => {
  it("posts a real form to the API with the guide and the business", async () => {
    const { response, html } = await page(`${base}/benefits/${SODA}/book`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-security-policy")).toContain(WHATSAPP_FORM);
    expect(response.headers.get("referrer-policy")).toBe("same-origin");
    expect(html).toContain('<meta name="referrer" content="same-origin"/>');
    const booking = form(html);
    expect(booking).toContain('method="post"');
    expect(booking).toContain('action="/api/v1/guest/bookings?lang=es"');
    expect(booking).toContain(
      `<input type="hidden" name="publicId" value="${FIXTURE_PUBLIC_ID}"/>`,
    );
    expect(booking).toContain(`<input type="hidden" name="businessId" value="${SODA}"/>`);
    expect(html).toContain('<h1 class="title" id="page-title">Reservar en Soda La Playa</h1>');
    expect(html).toContain("Por WhatsApp, con tu código");
    // The next open days: the fixture is closed on Sundays.
    const days = options(booking, "date");
    expect(days).toHaveLength(BOOKING_PAGE_DAYS);
    for (const day of days) expect(new Date(`${day}T12:00:00Z`).getUTCDay()).not.toBe(0);
    // Every quarter hour the open days offer, sorted.
    const times = options(booking, "time");
    expect(times).toContain("08:00");
    expect(times).toEqual([...times].sort());
    expect(times.every((time) => /^\d{2}:(00|15|30|45)$/.test(time ?? ""))).toBe(true);
    expect(booking).toContain('name="party"');
    expect(booking).toContain('min="1" max="20"');
    expect(booking).toContain("Nota para el comercio (opcional)");
    expect(booking).toContain("No incluyas teléfonos, correos ni documentos.");
    expect(booking).toContain(
      "Se abre un mensaje ya escrito al comercio. Queda pendiente hasta que lo confirme.",
    );
    expect(booking).toContain("El comercio verá tu número de WhatsApp.");
    // FR-009's third line (R5): the fixture house has extras.
    expect(booking).toContain("Tus reservas: Extras\u00a0› Mis pedidos y reservas");
    expect(booking).toMatch(
      /<button type="submit" class="button-whatsapp button-block"><svg [^>]*class="whatsapp-glyph">.*?<\/svg>Abrir WhatsApp<\/button>/,
    );
    // The script's booking strings ride along.
    expect(decode(html)).toContain(
      '"benefits.booking.until":"Hasta el {date}, mientras tu código vale"',
    );
  });

  it("asks Hora and Personas only when the business does", () => {
    const none = form(
      bookingPage({
        asksTime: false,
        asksParty: false,
        timeZone: "America/Costa_Rica",
        demo: false,
      }),
    );
    expect(none).not.toContain('name="time"');
    expect(none).not.toContain('name="party"');
    expect(none).toContain('name="date"');
    expect(none).toContain('name="note"');
    const party = form(
      bookingPage({
        asksTime: false,
        asksParty: true,
        timeZone: "America/Costa_Rica",
        demo: false,
      }),
    );
    expect(party).not.toContain('name="time"');
    expect(party).toContain('name="party"');
    const time = form(
      bookingPage({
        asksTime: true,
        asksParty: false,
        timeZone: "America/Costa_Rica",
        demo: false,
      }),
    );
    expect(time).toContain('name="time"');
    expect(time).not.toContain('name="party"');
  });

  it("shows each refusal after a form post as text", () => {
    // The page reads the code through bookingErrorText: every code there, the page itself twice
    // (a whole page takes about 200 ms to render).
    for (const code of BOOKING_ERRORS) {
      if (code === "date_outside_code") continue;
      expect(bookingErrorText(code, null, "es", t), code).toBe(
        t(`benefits.booking.errors.${code}`),
      );
    }
    // An unknown code, or a date outside the code without a valid day, reads as the generic text.
    for (const [code, until] of [
      ["validation_failed", null],
      ["<script>", null],
      ["date_outside_code", "<b>"],
    ] as const) {
      expect(bookingErrorText(code, until, "es", t)).toBe(
        "No pudimos guardar la reserva. Inténtalo de nuevo.",
      );
    }
    const booking: Booking = {
      asksTime: true,
      asksParty: true,
      timeZone: "America/Costa_Rica",
      demo: false,
    };
    const alert = /<p class="error" data-booking-error="true" role="alert">([^<]*)<\/p>/.exec(
      bookingPage(booking, "date_outside_code", "2026-12-14"),
    )?.[1];
    expect(decode(alert ?? "")).toBe(
      "Elige una fecha hasta el lunes, 14 de diciembre, mientras tu código vale.",
    );
    // No refusal, no alert text.
    expect(bookingPage(booking)).toContain(
      '<p class="error" data-booking-error="true" role="alert" hidden=""></p>',
    );
  });

  it("sends a business without bookings back to its page, and refuses other leaves", async () => {
    const { response } = await page(`${base}/benefits/${SHOP}/book`);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${base}/benefits/${SHOP}`);
    expect((await page(`${base}/benefits/${SODA}/books`)).response.status).toBe(404);
  });
});
