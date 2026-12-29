import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CodeState, GuestBenefits, GuestGuide } from "@guidesk/contracts";
import { BenefitsCode, QrImage } from "@guidesk/guest-ui";
import { mapLinks } from "@guidesk/domain";
import { fixtureBenefitsBusiness, fixtureGuide } from "../src/fixtures/guide.js";
import { BenefitsPage, benefitsViewOf, BusinessPage } from "../src/pages/benefits-pages.js";
import { HomePage } from "../src/pages/guide-pages.js";
import { translator } from "../src/i18n.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";
import { FIXED_ICONS } from "../src/assets.js";

/**
 * Spec 028 US2 to US5 on the guest guide (T029, T037, T048, T053): the tab and home card, G4, G5,
 * the code page, Mis puntos and Canjear puntos as the property link's shared-cacheable view.
 */
const t = translator("es");
const base = `/g/${FIXTURE_PUBLIC_ID}/es`;
const SHOP = "00000000-0000-4000-8000-0000000000b3";
const SODA = "00000000-0000-4000-8000-0000000000b1";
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

async function page(path: string, mapsKey: string | null = null) {
  const response = await fixtureHandler({ mapsKey })(get(path));
  return { response, html: await response.text() };
}

const code = (state: CodeState, variant: "compact" | "large" = "large") =>
  renderToString(<BenefitsCode code={state} t={t} locale="es" variant={variant} />);

const ACTIVE: CodeState = {
  state: "active",
  code: "SA-7Q4M-2HXP",
  validUntil: "2026-12-14",
  qr: { size: 25, path: "M2 2h7V3H2z" },
};

// Today is 10 December 2026, so the dates read the same whatever year the tests run in (spec 045).
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-10T18:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Benefits on the guide home (FR-010, FR-011)", () => {
  it("shows the same code card as «Beneficios», with the list's link (spec 036b GH-6, FR-037)", async () => {
    const { html } = await page(base);
    const card =
      /<section class="card benefit-card code-card"[^>]*>(.*?)<\/section>/s.exec(html)?.[1] ?? "";
    expect(card).toContain('id="benefits-code"');
    expect(card).toContain("SA-7Q4M-2HXP");
    // Compact: the QR waits behind «Mostrar el QR en caja», in the same sheet as «Beneficios».
    expect(card).not.toContain('class="qr"');
    expect(card).toContain(`href="${base}/benefits/code" data-sheet="code-sheet"`);
    expect(card).toContain("Tus puntos se ven con tu enlace de estadía");
    expect(card).toContain(`<a class="row-link" href="${base}/benefits">`);
    const sheet = /<dialog class="sheet" id="code-sheet".*?<\/dialog>/s.exec(html)?.[0] ?? "";
    expect(sheet).toContain('class="qr"');
    // The «Beneficios» page draws the same card, without the list's link.
    const list = (await page(`${base}/benefits`)).html;
    const same =
      /<section class="card benefit-card code-card"[^>]*>(.*?)<\/section>/s.exec(list)?.[1] ?? "";
    expect(card.replace(/<a class="row-link".*$/s, "")).toBe(same);
    // The script's Benefits strings ride along on pages that show Benefits.
    expect(html).toContain('"benefits.youHaveOther":"Tienes {count} puntos"');
  });

  it("hides the tab and the card where the house has no Benefits (no pin, or none in its country)", () => {
    const guide: GuestGuide = { ...fixtureGuide(FIXTURE_PUBLIC_ID, "es")!, benefits: null };
    const html = renderToString(<HomePage t={t} locale="es" assets={assets} guide={guide} />);
    expect(html).not.toContain("/benefits");
    expect(html).not.toContain("benefit-card");
    expect(html).not.toContain("benefits.youHaveOther");
  });
});

describe("the code card (FR-012, FR-020)", () => {
  it("draws the three states", () => {
    const active = code(ACTIVE);
    expect(active).toContain('class="qr"');
    expect(active).toContain("benefit-code-large");
    expect(active).toContain("Válido hasta el 14 de diciembre");
    // Compact (the home card and G4): no QR.
    expect(code(ACTIVE, "compact")).not.toContain('class="qr"');
    expect(code({ state: "none" })).toContain("Tu código aparecerá aquí cuando esté listo");
    expect(code({ state: "none" })).not.toContain("durante tu estadía");
    const expired = code({ state: "expired", validUntil: "2026-12-01" });
    expect(expired).toContain("Venció el 1 de diciembre");
    // Spec 045 FR-B01: a last day in another year names it.
    expect(code({ ...ACTIVE, validUntil: "2027-01-21" })).toContain(
      "Válido hasta el 21 de enero de 2027",
    );
    expect(expired).not.toContain("SA-");
  });

  it("names the code character by character for screen readers", () => {
    const html = code(ACTIVE);
    expect(html).toContain('<span aria-hidden="true" translate="no">SA-7Q4M-2HXP</span>');
    expect(html).toContain('<span class="visually-hidden">Código: S A, 7 Q 4 M, 2 H X P</span>');
  });

  it("draws the QR only from plain path data", () => {
    const label = "QR";
    expect(
      renderToString(<QrImage qr={{ size: 25, path: "M2 2h7V3H2z" }} label={label} />),
    ).toContain('<path d="M2 2h7V3H2z" fill="#000"></path>');
    for (const qr of [
      { size: 25, path: 'M2 2"/><script>alert(1)</script>' },
      { size: 25, path: "M2 2 L4 4" },
      { size: 0, path: "M2 2h7V3H2z" },
      { size: 2.5, path: "M2 2h7V3H2z" },
    ]) {
      expect(renderToString(<QrImage qr={qr} label={label} />)).toBe("");
    }
  });
});

const card = (id: string, name: string, distanceMeters: number) => ({
  id,
  name,
  category: "food" as const,
  offer: { text: "10 % de descuento", condition: null },
  distanceMeters,
  photo: null,
});

const listed = (overrides: Partial<GuestBenefits>): GuestBenefits => ({
  code: ACTIVE,
  scope: 10,
  category: null,
  groups: [],
  page: 1,
  hasMore: false,
  nextRadius: 25,
  ...overrides,
});

const g4 = (benefits: GuestBenefits) =>
  renderToString(
    <BenefitsPage
      t={t}
      locale="es"
      assets={assets}
      guide={fixtureGuide(FIXTURE_PUBLIC_ID, "es")!}
      mapsKey={null}
      benefits={benefits}
    />,
  );

describe("G4 Benefits (FR-011 to FR-013)", () => {
  it("shows the code, the points, the filters, the businesses and then the steps (V1-09)", async () => {
    const { response, html } = await page(`${base}/benefits`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const order = [
      "Descuentos en comercios cerca de la casa",
      "SA-7Q4M-2HXP",
      "QR de descuento",
      "Tus puntos se ven con tu enlace de estadía",
      "Comercios con descuento",
      ">10 km<",
      "Soda La Playa",
      "Recuerdos Sámara",
      "Cómo funciona",
    ].map((text) => html.indexOf(text));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The card is compact: the QR and the till lines wait in the sheet, a page without script.
    const card = /<section class="card benefit-card code-card"[^>]*>(.*?)<\/section>/s.exec(
      html,
    )?.[1];
    expect(card).toBeDefined();
    expect(card).not.toContain('class="qr"');
    expect(card).toContain(`href="${base}/benefits/code" data-sheet="code-sheet"`);
    // Spec 044 FR-C01 (image 5, option A): «Compartir» on the title's line, so nothing comes
    // between the card and the businesses (V1-09).
    const share = html.indexOf('aria-label="Compartir con tu grupo"');
    expect(share).toBeGreaterThan(html.indexOf('id="page-title"'));
    expect(share).toBeLessThan(html.indexOf("Descuentos en comercios cerca de la casa"));
    expect(html).not.toContain("share-group");
    const sheet = /<dialog class="sheet" id="code-sheet"[^>]*>(.*?)<\/dialog>/s.exec(html)?.[1];
    expect(sheet).toContain('class="qr"');
    expect(sheet).toContain("benefit-code-large");
    // Spec 047 FR-C01: one line, the founder's.
    expect(sheet).not.toContain("Un solo código para todos los comercios");
    expect(sheet).toContain("Muestra tu código QR antes de pagar para recibir el descuento");
    expect(sheet).toContain("Tu código Guidesk");
    // The stay link's script shows the balance and «Ver mis puntos».
    expect(card).toMatch(
      /<span data-benefits-stay="true" hidden="">.*href="[^"]+\/benefits\/points"/s,
    );
    expect(html).toMatch(/<details class="card how-card"><summary>Cómo funciona<\/summary>/);
    expect(html).toContain("Comida · a 450 m");
    expect(html).toContain("10 % de descuento");
    // Tours del Río is 12.4 km away: not within the default 10 km.
    expect(html).not.toContain("Tours del Río");
    // The Benefits tab is the current one.
    expect(html).toMatch(/href="[^"]+\/benefits" aria-current="page"/);
  });

  it("offers five stops as a slider over plain links, with the count (spec 036b FR-001 to FR-004)", async () => {
    const { html } = await page(`${base}/benefits`);
    for (const km of [10, 25, 50, 100]) {
      expect(html).toContain(`href="${base}/benefits?r=${km}"`);
    }
    expect(html).toMatch(
      /href="[^"]+\?r=10" aria-current="page" data-benefits-scope="10">10 km<\/a>/,
    );
    expect(html).toContain(
      `href="${base}/benefits?r=country" data-benefits-scope="country">Todo el país</a>`,
    );
    // The native range, hidden until the script runs, named by the visible label.
    const range = /<input type="range"[^>]*>/.exec(html)?.[0] ?? "";
    expect(range).toContain('min="0" max="4" step="1"');
    expect(range).toContain('aria-labelledby="distance-label"');
    expect(range).toContain('aria-valuetext="10 km"');
    expect(range).toContain('data-names="10 km|25 km|50 km|100 km|Todo el país"');
    expect(range).toContain('hidden=""');
    expect(range).toContain('value="0"');
    expect(html).toContain(
      '<span class="distance-label" id="distance-label">Distancia desde la casa</span>',
    );
    // FR-002: the value and the businesses in range, above the track.
    const line = async (query: string) =>
      /data-benefits-value="true">([^<]+)</.exec(
        (await page(`${base}/benefits${query}`)).html,
      )?.[1];
    expect(await line("")).toBe("Hasta 10 km · 2 comercios");
    expect(await line("?r=25")).toBe("Hasta 25 km · 3 comercios");
    expect(await line("?r=50")).toBe("Hasta 50 km · 4 comercios");
    expect(await line("?r=country")).toBe("Todo el país · 5 comercios");
    expect(await line("?r=25&c=tours")).toBe("Hasta 25 km · 1 comercio");
    const wider = await page(`${base}/benefits?r=25`);
    expect(wider.html).toContain("Tours · a 12,4 km");
    expect(wider.html).toMatch(/aria-valuetext="25 km"/);
    // A distance it does not offer falls back to 10 km.
    expect((await page(`${base}/benefits?r=15`)).html).not.toContain("Tours del Río");
  });

  it("filters by category with a visible label and keeps the distance (FR-007)", async () => {
    const { html } = await page(`${base}/benefits?r=25&c=tours`);
    expect(html).toContain("Tours del Río");
    expect(html).not.toContain("Soda La Playa");
    expect(html).toContain('<span class="distance-label" id="category-label">Categoría</span>');
    expect(html).toContain(
      '<nav class="chips" aria-labelledby="category-label" data-benefits-chips="true">',
    );
    expect(html).toMatch(
      /href="[^"]+\?r=25&amp;c=tours" aria-current="page" data-benefits-category="tours">Tours/,
    );
    // The stops keep the category.
    expect(html).toMatch(
      /href="[^"]+\?r=25&amp;c=tours" aria-current="page" data-benefits-scope="25">25 km<\/a>/,
    );
    // Anything else shows every category.
    expect((await page(`${base}/benefits?c=%3Cscript%3E`)).html).toContain("Soda La Playa");
  });

  it("says when nothing is that close, and offers the next stop (FR-006)", async () => {
    const { html } = await page(`${base}/benefits?c=tours`);
    expect(html).toContain("No hay comercios de Tours a menos de 10 km de la casa.");
    expect(html).toContain(
      `href="${base}/benefits?r=25&amp;c=tours" data-benefits-scope="25">Ver hasta 25 km</a>`,
    );
    expect(html).not.toContain("Ver todo el país");
    const last = g4(listed({ scope: 100, nextRadius: null }));
    expect(last).toContain("No hay comercios a menos de 100 km de la casa.");
    expect(last).not.toContain("Ver hasta");
    expect(last).toContain('data-benefits-scope="country">Ver todo el país</a>');
    const country = g4(listed({ scope: "country", nextRadius: null }));
    expect(country).not.toContain("Ver todo el país");
  });

  it("returns the list alone for `part=list`, with the page's checks and cache (FR-005)", async () => {
    const full = await page(`${base}/benefits?r=25`);
    const part = await page(`${base}/benefits?r=25&part=list`);
    expect(part.response.status).toBe(200);
    expect(part.response.headers.get("cache-control")).toBe(
      full.response.headers.get("cache-control"),
    );
    expect(part.html).toMatch(
      /^<div class="benefits-results" data-benefits-results="true" data-value-line="Hasta 25 km · 3 comercios">/,
    );
    expect(part.html).not.toContain("<html");
    expect(part.html).not.toContain("data-benefits-distance");
    expect(part.html).toContain("Tours del Río");
    // The full page draws the same list; any other `part` is the full page.
    expect(full.html).toContain(part.html);
    expect((await page(`${base}/benefits?r=25&part=x`)).html).toMatch(/^<!doctype html>/);
    // AC-SEC-002: unknown values fall back and are never echoed.
    const odd = await page(`${base}/benefits?r=999&c=%3Cscript%3E&part=list`);
    expect(odd.html).toContain('data-value-line="Hasta 10 km · 2 comercios"');
    expect(odd.html).not.toContain("script");
    expect(odd.html).not.toContain("999");
  });

  it("shows six per category under «Todos» and pages one category by 24", () => {
    const six = Array.from({ length: 6 }, (_, index) =>
      card(`00000000-0000-4000-8000-00000000010${index}`, `Soda ${index}`, 100 * (index + 1)),
    );
    const all = g4(listed({ groups: [{ category: "food", total: 9, businesses: six }] }));
    expect(all).toContain(`href="${base}/benefits?r=10&amp;c=food">Ver los 9 de Comida\u00a0›</a>`);
    const one = g4(
      listed({
        category: "food",
        page: 2,
        hasMore: true,
        groups: [{ category: "food", total: 60, businesses: six }],
      }),
    );
    expect(one).toContain(`href="${base}/benefits?r=10&amp;c=food&amp;p=3">Ver más</a>`);
    expect(one).not.toContain("Ver los 60");
    expect(
      g4(listed({ category: "food", groups: [{ category: "food", total: 6, businesses: six }] })),
    ).not.toContain("Ver más");
  });

  it("reads the view from the address and falls back to the defaults", () => {
    const view = (query: string) => benefitsViewOf(new URLSearchParams(query));
    expect(view("")).toEqual({ scope: 10, category: null, page: 1 });
    expect(view("r=50&c=souvenirs&p=3")).toEqual({ scope: 50, category: "souvenirs", page: 3 });
    expect(view("r=country")).toEqual({ scope: "country", category: null, page: 1 });
    expect(view("r=15&c=bars&p=2")).toEqual({ scope: 10, category: null, page: 1 });
    expect(view("c=food&p=51")).toEqual({ scope: 10, category: "food", page: 1 });
    expect(view("c=food&p=02")).toEqual({ scope: 10, category: "food", page: 1 });
  });

  it("sends Explore to Benefits and unknown Benefits paths nowhere", async () => {
    const explore = await page(`${base}/explore`);
    expect(explore.response.headers.get("location")).toBe(`${base}/benefits`);
    expect((await page(`${base}/benefits/nope`)).response.status).toBe(404);
    expect((await page(`${base}/benefits/points/extra`)).response.status).toBe(404);
    expect((await page(`${base}/benefits/${SODA}/other`)).response.status).toBe(404);
    const missing = await page(`${base}/benefits/00000000-0000-4000-8000-0000000000ff`);
    expect(missing.response.status).toBe(302);
    expect(missing.response.headers.get("location")).toBe(`${base}/benefits`);
  });
});

describe("G5 one business and the code page (FR-014 to FR-016)", () => {
  it("gives a gallery of two or more photos ‹ › buttons for the script to show (spec 036b FR-012)", async () => {
    const { html } = await page(`${base}/benefits/${SODA}`);
    expect(html).toContain('<div class="business-photos" id="business-photos">');
    expect(html.match(/<img[^>]*src="\/icons\/icon[^"]*"/g)).toHaveLength(3);
    expect(html).toMatch(
      /<button type="button" class="gallery-arrow gallery-prev" aria-label="Foto anterior" aria-controls="business-photos" data-gallery="-1" hidden="">/,
    );
    expect(html).toMatch(
      /<button type="button" class="gallery-arrow gallery-next" aria-label="Foto siguiente" aria-controls="business-photos" data-gallery="1" hidden="">/,
    );
    // One photo or none: no arrows.
    const other = await page(`${base}/benefits/00000000-0000-4000-8000-0000000000b2`);
    expect(other.html).not.toContain("gallery-arrow");
  });

  it("shows the offer, «Mostrar mi código», hours and the address", async () => {
    const { html } = await page(`${base}/benefits/${SODA}`);
    expect(html).toContain("Tu descuento");
    expect(html).toContain(`href="${base}/benefits/${SODA}/code"`);
    expect(html).toContain('data-sheet="code-sheet"');
    expect(html).toContain("Mostrar mi código");
    expect(html).toContain("Horario");
    // Spec 036b FR-017: the next change, the days grouped, and the address on its lines.
    expect(html).toContain('<p class="hours-next">Abre mañana a las 08:00</p>');
    expect(html).toContain("<li><span>Lun–Sáb</span> <span>08:00–18:00</span></li>");
    expect(html).toContain("<li><span>Dom</span> <span>Cerrado</span></li>");
    expect(html).not.toContain("Lunes");
    expect(html).toContain(
      '<p class="address-lines"><span>Calle Ficticia 45</span><span>Sámara, Nicoya, Guanacaste</span></p>',
    );
    expect(html).toContain('<dialog class="sheet" id="code-sheet"');
    // No pin: no map frame and no frame origin in the policy.
    expect(html).not.toContain("<iframe");
  });

  it("puts the map apps in the «Dirección» card: Uber only with a pin (spec 038 FR-001)", async () => {
    const card = (html: string) => {
      const start = html.indexOf('aria-labelledby="business-address"');
      return html.slice(start, html.indexOf("</section>", start));
    };
    const { html } = await page(`${base}/benefits/${SODA}`);
    expect(card(html)).toContain('aria-label="Abrir en Google Maps"');
    expect(card(html)).toContain('aria-label="Abrir en Waze"');
    expect(html).not.toContain("uber.com");
    // FR-002: the place only; nothing about the guest, the stay or the house.
    expect(card(html)).toContain(
      'href="https://waze.com/ul?q=Calle%20Ficticia%2045%3B%20S%C3%A1mara%2C%20Nicoya%2C%20Guanacaste&amp;navigate=yes"',
    );
    // The «Cómo llegar» pill is gone.
    expect(html).not.toContain(">Cómo llegar</a>");

    const guide = fixtureGuide(FIXTURE_PUBLIC_ID, "es")!;
    const business = fixtureBenefitsBusiness(FIXTURE_PUBLIC_ID, SODA, "es")!;
    const place = { latitude: 9.88, longitude: -85.53 };
    const draw = (change: Partial<typeof business>) =>
      renderToString(
        <BusinessPage
          t={t}
          locale="es"
          assets={assets}
          mapsKey={null}
          guide={guide}
          business={{ ...business, ...change }}
        />,
      );
    const pinned = draw({ pin: place, map: mapLinks(place, business.address, business.name) });
    expect(card(pinned)).toContain("https://m.uber.com/looking?pickup=my_location");
    // Neither a pin nor an address: no card.
    const nowhere = draw({ pin: null, map: null, address: null, addressLines: [] });
    expect(nowhere).not.toContain("business-address");
  });

  it("says when to book next to the WhatsApp button (spec 038 FR-004)", async () => {
    const { html } = await page(`${base}/benefits/${SODA}`);
    const booking = html.slice(html.indexOf('class="booking-callout"'));
    expect(booking.slice(0, booking.indexOf("</section>"))).toMatch(
      /Reservar por WhatsApp<\/a><p class="muted">Se reserva mientras tu código vale<\/p>/,
    );
    expect(html.match(/Se reserva mientras tu código vale/g)).toHaveLength(1);
  });

  it("names the souvenir shop as where points are redeemed, with its catalog", async () => {
    const { html } = await page(`${base}/benefits/${SHOP}`);
    expect(html).toContain("Aquí canjeas tus puntos");
    expect(html).toContain("Mostrar mi código para canjear");
    expect(html).toContain("Canjéalos antes del 14 de diciembre");
    expect(html).toContain("Taza");
    expect(html).toContain("20 puntos");
    expect(html).toContain('data-benefits-missing="60"');
  });

  it("serves the code at cashier size without script", async () => {
    const { response, html } = await page(`${base}/benefits/${SODA}/code`);
    expect(response.status).toBe(200);
    expect(html).toContain("benefit-code-large");
    expect(html).toContain('class="qr"');
    expect(html).toContain(`href="${base}/benefits/${SODA}"`);
    expect(html).not.toContain("Un solo código para todos los comercios");
    // G4's own (V1-09): back to «Beneficios», with the till lines.
    const g4Code = await page(`${base}/benefits/code`);
    expect(g4Code.response.status).toBe(200);
    expect(g4Code.html).toContain("benefit-code-large");
    expect(g4Code.html).toContain('class="qr"');
    expect(g4Code.html).toContain("Muestra tu código QR antes de pagar para recibir el descuento");
    expect(g4Code.html).toMatch(
      new RegExp(`href="${base}/benefits"[^>]*>[^<]*(<[^>]+>[^<]*)*Beneficios`),
    );
  });
});

describe("Mis puntos and Canjear puntos (FR-017, FR-021 to FR-024)", () => {
  it("tells the property link where points are, and keeps the stay's parts for the script", async () => {
    const { html } = await page(`${base}/benefits/points`);
    expect(html).toContain("Mis puntos");
    expect(html).toContain("Tus puntos se ven con tu enlace de estadía");
    expect(html).toContain("1 punto por cada ₡1.000 de compra");
    expect(html).toContain("Los puntos no son dinero ni se cambian por colones.");
    expect(html).toMatch(/<section[^>]*data-benefits-stay="true"[^>]*hidden=""/);
    // AC-SEC-001: the report form ships inert in a template; only the stay link's script uses it.
    const template = html.indexOf('<template id="report-sheet-template">');
    const sheet = html.indexOf('<dialog class="sheet" id="report-sheet"');
    expect(template).toBeGreaterThan(-1);
    expect(sheet).toBeGreaterThan(template);
    expect(html.indexOf("</template>", template)).toBeGreaterThan(sheet);
    expect(html.match(/id="report-sheet"/g)).toHaveLength(1);
    expect(html).toContain('id="report-business-error"');
    expect(html).toContain(`href="${base}/benefits/redeem"`);
    // Spec 036b FR-020 (G-14): «Canjear puntos» waits for the stay link's script.
    expect(html).toMatch(
      new RegExp(
        `<ul class="group" data-benefits-stay="true" hidden=""><li><a class="row" href="${base}/benefits/redeem"`,
      ),
    );
  });

  it("lists the nearest souvenir shops in the country and their catalog", async () => {
    const { html } = await page(`${base}/benefits/redeem`);
    expect(html).toContain("Dónde canjear");
    // The way back names the page it goes to.
    const back = html.indexOf(`class="bar-back" href="${base}/benefits/points"`);
    expect(back).toBeGreaterThan(-1);
    expect(html.slice(back, html.indexOf("</a>", back))).toContain(">Mis puntos</span>");
    // Spec 038 FR-003: each shop's «Cómo llegar» leads to the address on its page.
    expect(html).toContain(`<a href="${base}/benefits/${SHOP}#business-address">Cómo llegar</a>`);
    for (const tag of html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? []) {
      expect(tag).toContain('rel="noopener noreferrer"');
    }
    expect(html).toContain("Recuerdos Sámara");
    expect(html).toContain("Camiseta");
    expect(html).toContain("60 puntos");
    expect(html).not.toContain("Soda La Playa");
  });
});
