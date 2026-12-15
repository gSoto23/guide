import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CodeState, GuestBenefits, GuestGuide } from "@guidesk/contracts";
import { BenefitsCode, QrImage } from "@guidesk/guest-ui";
import { fixtureGuide } from "../src/fixtures/guide.js";
import { BenefitsPage, benefitsViewOf } from "../src/pages/benefits-pages.js";
import { HomePage } from "../src/pages/guide-pages.js";
import { translator } from "../src/i18n.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";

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

describe("Benefits on the guide home (FR-010, FR-011)", () => {
  it("shows the card with the code, where to see points and the list's link", async () => {
    const { html } = await page(base);
    const card = /<section class="card benefit-card"[^>]*>(.*?)<\/section>/s.exec(html)?.[1] ?? "";
    expect(card).toContain("Guidesk Benefits");
    expect(card).toContain("SA-7Q4M-2HXP");
    // The home card is compact: no QR there.
    expect(card).not.toContain('class="qr"');
    expect(card).toContain("Tus puntos se ven con tu enlace de estadía");
    expect(card).toContain(`href="${base}/benefits"`);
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
  it("draws the four states", () => {
    const active = code(ACTIVE);
    expect(active).toContain('class="qr"');
    expect(active).toContain("benefit-code-large");
    expect(active).toContain("Válido hasta el 14 de diciembre");
    // Compact (the home card and G4): no QR.
    expect(code(ACTIVE, "compact")).not.toContain('class="qr"');
    expect(code({ state: "upcoming", validFrom: "2026-12-20" })).toContain(
      "Tu código aparece durante tu estadía",
    );
    expect(code({ state: "none" })).toContain("Tu código aparece durante tu estadía");
    const expired = code({ state: "expired", validUntil: "2026-12-01" });
    expect(expired).toContain("Venció el 1 de diciembre");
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
  propertyLinkCode: ACTIVE,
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
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=60, stale-if-error=86400",
    );
    const order = [
      "Descuentos en comercios cerca de la casa",
      "SA-7Q4M-2HXP",
      "Mostrar el QR en caja",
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
    const sheet = /<dialog class="sheet" id="code-sheet"[^>]*>(.*?)<\/dialog>/s.exec(html)?.[1];
    expect(sheet).toContain('class="qr"');
    expect(sheet).toContain("benefit-code-large");
    expect(sheet).toContain("Un solo código para todos los comercios");
    expect(sheet).toContain("Muéstralo en caja antes de pagar");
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

  it("widens the distance with chips that are plain links, and offers the whole country", async () => {
    const { html } = await page(`${base}/benefits`);
    for (const km of [10, 25, 50, 100]) {
      expect(html).toContain(`href="${base}/benefits?r=${km}"`);
    }
    expect(html).toMatch(/href="[^"]+\?r=10" aria-current="page">10 km<\/a>/);
    expect(html).toContain(`href="${base}/benefits?r=country">Todo el país</a>`);
    const wider = await page(`${base}/benefits?r=25`);
    expect(wider.html).toContain("Tours · a 12,4 km");
    expect(wider.html).toMatch(/href="[^"]+\?r=25" aria-current="page">25 km/);
    expect((await page(`${base}/benefits?r=country`)).html).toContain("Tours del Río");
    // A distance it does not offer falls back to 10 km.
    expect((await page(`${base}/benefits?r=15`)).html).not.toContain("Tours del Río");
  });

  it("filters by category and keeps the distance", async () => {
    const { html } = await page(`${base}/benefits?r=25&c=tours`);
    expect(html).toContain("Tours del Río");
    expect(html).not.toContain("Soda La Playa");
    expect(html).toMatch(/href="[^"]+\?r=25&amp;c=tours" aria-current="page">Tours/);
    // The distance chips keep the category.
    expect(html).toMatch(/href="[^"]+\?r=25&amp;c=tours" aria-current="page">25 km<\/a>/);
    // Anything else shows every category.
    expect((await page(`${base}/benefits?c=%3Cscript%3E`)).html).toContain("Soda La Playa");
  });

  it("says when nothing is that close, and links the next distance and the whole country", async () => {
    const { html } = await page(`${base}/benefits?c=tours`);
    expect(html).toContain("No hay comercios de Tours a menos de 10 km de la casa.");
    expect(html).toContain(`href="${base}/benefits?r=25&amp;c=tours">Ver a 25 km</a>`);
    expect(html).toContain(`href="${base}/benefits?r=country&amp;c=tours">Ver todo el país</a>`);
    const last = g4(listed({ scope: 100, nextRadius: null }));
    expect(last).toContain("No hay comercios a menos de 100 km de la casa.");
    expect(last).not.toContain("Ver a ");
    expect(last).toContain("Ver todo el país");
  });

  it("shows six per category under «Todos» and pages one category by 24", () => {
    const six = Array.from({ length: 6 }, (_, index) =>
      card(`00000000-0000-4000-8000-00000000010${index}`, `Soda ${index}`, 100 * (index + 1)),
    );
    const all = g4(listed({ groups: [{ category: "food", total: 9, businesses: six }] }));
    expect(all).toContain(`href="${base}/benefits?r=10&amp;c=food">Ver los 9 de Comida ›</a>`);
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
  it("shows the offer, «Mostrar mi código», hours and the address", async () => {
    const { html } = await page(`${base}/benefits/${SODA}`);
    expect(html).toContain("Tu descuento");
    expect(html).toContain(`href="${base}/benefits/${SODA}/code"`);
    expect(html).toContain('data-sheet="code-sheet"');
    expect(html).toContain("Mostrar mi código");
    expect(html).toContain("Horario");
    expect(html).toContain("08:00–18:00");
    expect(html).toContain("Cerrado");
    expect(html).toContain("Calle Ficticia 45; Sámara, Nicoya, Guanacaste");
    expect(html).toContain('<dialog class="sheet" id="code-sheet"');
    // No pin: no map frame and no frame origin in the policy.
    expect(html).not.toContain("<iframe");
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
    // G4's own (V1-09): back to Benefits, with the till lines.
    const g4Code = await page(`${base}/benefits/code`);
    expect(g4Code.response.status).toBe(200);
    expect(g4Code.html).toContain("benefit-code-large");
    expect(g4Code.html).toContain('class="qr"');
    expect(g4Code.html).toContain("Muéstralo en caja antes de pagar");
    expect(g4Code.html).toMatch(
      new RegExp(`href="${base}/benefits"[^>]*>[^<]*(<[^>]+>[^<]*)*Benefits`),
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
  });

  it("lists the nearest souvenir shops in the country and their catalog", async () => {
    const { html } = await page(`${base}/benefits/redeem`);
    expect(html).toContain("Dónde canjear");
    // The way back names the page it goes to.
    const back = html.indexOf(`class="bar-back" href="${base}/benefits/points"`);
    expect(back).toBeGreaterThan(-1);
    expect(html.slice(back, html.indexOf("</a>", back))).toContain("<span>Mis puntos</span>");
    for (const tag of html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? []) {
      expect(tag).toContain('rel="noopener noreferrer"');
    }
    expect(html).toContain("Recuerdos Sámara");
    expect(html).toContain("Camiseta");
    expect(html).toContain("60 puntos");
    expect(html).not.toContain("Soda La Playa");
  });
});
