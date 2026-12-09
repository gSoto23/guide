import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CodeState, GuestGuide } from "@guidesk/contracts";
import { BenefitsCode, QrImage } from "../src/components/benefits.js";
import { fixtureGuide } from "../src/fixtures/guide.js";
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

const code = (state: CodeState) => renderToString(<BenefitsCode code={state} t={t} locale="es" />);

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

  it("hides the tab and the card where the zone has no Benefits", () => {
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
    expect(active).toContain("Válido hasta el 14 de diciembre");
    expect(active).toContain("Un solo código para todos los comercios");
    expect(active).toContain("Muéstralo en caja antes de pagar");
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

describe("G4 Benefits (FR-011 to FR-013)", () => {
  it("shows the zone, the code, the steps, the points and the businesses in order", async () => {
    const { response, html } = await page(`${base}/benefits`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=60, stale-if-error=86400",
    );
    const order = [
      "Comercios con descuento en Sámara",
      'class="qr"',
      "Cómo funciona",
      "Tus puntos",
      "Ver comercios con descuento",
      "Soda La Playa",
    ].map((text) => html.indexOf(text));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Comida · a 450 m");
    expect(html).toContain("Tours · a 2,4 km");
    expect(html).toContain("10 % de descuento");
    // The Benefits tab is the current one.
    expect(html).toMatch(/href="[^"]+\/benefits" aria-current="page"/);
  });

  it("filters with chips that are plain links", async () => {
    const { html: all } = await page(`${base}/benefits`);
    expect(all).toContain(`href="${base}/benefits?c=food"`);
    expect(all).toMatch(/<a class="chip" href="[^"]+\/benefits" aria-current="page">Todos<\/a>/);
    const { html } = await page(`${base}/benefits?c=tours`);
    expect(html).toContain("Tours del Río");
    expect(html).not.toContain("Soda La Playa");
    expect(html).toMatch(/href="[^"]+\?c=tours" aria-current="page">Tours/);
    // Anything else shows every business.
    expect((await page(`${base}/benefits?c=%3Cscript%3E`)).html).toContain("Soda La Playa");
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
    expect(html).toContain('<dialog class="sheet" id="report-sheet"');
    expect(html).toContain('name="approxAmountCrc"');
    expect(html).toContain(`href="${base}/benefits/redeem"`);
  });

  it("lists where to redeem and the catalog", async () => {
    const { html } = await page(`${base}/benefits/redeem`);
    expect(html).toContain("Dónde canjear");
    expect(html).toContain("Recuerdos Sámara");
    expect(html).toContain("Camiseta");
    expect(html).toContain("60 puntos");
    expect(html).not.toContain("Soda La Playa");
  });
});
