import { afterEach, describe, expect, it, vi } from "vitest";
import { benefitsView } from "@guidesk/contracts";
import { fixtureBenefits, fixtureGuide } from "../src/fixtures/guide.js";
import { FIXTURE_PUBLIC_ID, fixtureHandler, get } from "./helpers.js";

/**
 * ADR-0017 (founder 2026-12-27): past the stay window, while the stay's Benefits still work, the
 * API answers the guide with `access: "benefits"`. The guide sends every page but Benefits and
 * Emergencias to Benefits, and its tab bar keeps Beneficios alone: no Inicio, Extras or chat.
 */
const stay = `/g/${FIXTURE_PUBLIC_ID}`;
const SECTION = "00000000-0000-4000-8000-000000000001";
const cookie = `guidesk_guest=${"A".repeat(42)}b`;

afterEach(() => {
  vi.unstubAllGlobals();
});

function benefitsOnly() {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes(`/guides/${FIXTURE_PUBLIC_ID}/benefits`)) {
      return Response.json(
        fixtureBenefits(FIXTURE_PUBLIC_ID, "es", { scope: 10, category: null, page: 1 }),
      );
    }
    return Response.json(benefitsView(fixtureGuide(FIXTURE_PUBLIC_ID, "es")!));
  });
  return fixtureHandler({ fixtures: false });
}

describe("a stay link after the stay window (ADR-0017)", () => {
  it.each([`${stay}/es`, `${stay}/es/arrival`, `${stay}/es/${SECTION}`, `${stay}/es/extras`])(
    "sends %s to Benefits",
    async (path) => {
      const response = await benefitsOnly()(get(path, { cookie }));
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe(`${stay}/es/benefits`);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    },
  );

  it("shows Benefits with Beneficios as the only tab, and nothing of the guide", async () => {
    const response = await benefitsOnly()(get(`${stay}/es/benefits`, { cookie }));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('data-label="Beneficios"');
    expect(html).not.toContain('data-label="Inicio"');
    expect(html).not.toContain('data-label="Extras"');
    expect(html).not.toContain("data-ask");
    expect(html).not.toContain(`${stay}/es/extras`);
    expect(html).not.toContain("Wi-Fi");
  });

  it("offers the group the discounts, not the house (spec 044 FR-C01)", async () => {
    const response = await benefitsOnly()(get(`${stay}/es/benefits`, { cookie }));
    const html = await response.text();
    expect(html).toContain("Compartir con tu grupo");
    expect(html).toContain("Cada persona ve los descuentos en su celular");
    expect(html).toContain(
      "Envíalo solo a quienes viajaron contigo: con él usan tu código Guidesk.",
    );
    const sheet = /<dialog class="sheet" id="share-sheet"[^>]*>(.*?)<\/dialog>/s.exec(html)?.[1];
    expect(sheet).toContain('data-share-text="Casa Demo: los descuentos de nuestra estadía."');
    expect(sheet).not.toContain("código de confirmación");
    // After the stay the link no longer opens the guide, so the title speaks of the discounts.
    expect(html).toMatch(/<dialog class="sheet" id="share-sheet"[^>]*aria-labelledby="([^"]+)"/);
    expect(sheet).toContain("Comparte tus descuentos con tu grupo");
    expect(sheet).not.toMatch(/la guía/);
  });

  it("puts «Compartir» on the title's line, so the businesses keep the first screen (spec 044, V1-09)", async () => {
    const response = await benefitsOnly()(get(`${stay}/es/benefits`, { cookie }));
    const html = await response.text();
    const line = /<div class="page-head-line">(.*?)<\/div>/s.exec(html)?.[1] ?? "";
    expect(line).toMatch(/^<h1 class="title" id="page-title">Tus beneficios Guidesk<\/h1><button /);
    expect(line).toContain('aria-label="Compartir con tu grupo"');
    expect(line).toContain("data-share-open");
    expect(line).toContain('<span class="share-button-label">Compartir</span>');
    // One way to open the sheet on this page: no row under the code card.
    expect(html.match(/data-share-open/g)).toHaveLength(1);
    expect(html).not.toContain("share-group");
  });

  it("keeps Emergencias", async () => {
    const response = await benefitsOnly()(get(`${stay}/es/emergency`, { cookie }));
    expect(response.status).toBe(200);
  });
});
