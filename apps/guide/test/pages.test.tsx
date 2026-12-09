import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GuestGuide } from "@guidesk/contracts";
import { fixtureGuide } from "../src/fixtures/guide.js";
import { SectionPage, HomePage } from "../src/pages/guide-pages.js";
import { translator } from "../src/i18n.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";

/** What guests see (feature 004 T022): order, facts, placeholders, disclosures, languages. */
const assets = {
  script: "/a.js",
  style: "/a.css",
  chatScript: "/c.js",
  chatStyle: "/c.css",
  publicDir: "/tmp",
};

function render(guide: GuestGuide, sectionId?: string): string {
  const input = { t: translator(guide.language), locale: guide.language, assets, guide };
  return renderToString(
    sectionId ? <SectionPage {...input} sectionId={sectionId} /> : <HomePage {...input} />,
  );
}

const base = fixtureGuide(FIXTURE_PUBLIC_ID, "es")!;

describe("guide pages", () => {
  it("lists visible sections in order with Arrival first, the times, and emergency last", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    // Feature 023: grouped rows; emergency is the red row at the end, not a section row.
    const order = ["Llegada y acceso", "Wi-Fi", "Normas de la casa", "Electrodomésticos", "Salida"];
    const positions = order.map((title) => html.indexOf(`<span class="row-title">${title}</span>`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    const emergency = html.indexOf('<a class="row row-danger"');
    expect(emergency).toBeGreaterThan(positions.at(-1)!);
    expect(html).not.toContain('<span class="row-title">Emergencias</span>');
    expect(html).toContain("desde las 15:00");
    expect(html).toContain("hasta las 11:00");
    expect(html).toContain("https://maps.apple.com/?q=");
    expect(html).toContain("https://www.google.com/maps/search/?api=1&amp;query=");
    expect(html).toContain("https://waze.com/ul?q=");
    expect(html).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/emergency"`);
    expect(html).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/en"`);
  });

  it("shows up to four quick actions, and the Wi-Fi and directions sheets", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    const quick = html.match(/<a class="quick-action"[^>]*>/g) ?? [];
    expect(quick.length).toBeGreaterThanOrEqual(2);
    expect(quick.length).toBeLessThanOrEqual(4);
    expect(quick[0]).toContain('data-sheet="sheet-wifi"');
    expect(html).toContain(
      '<dialog class="sheet" id="sheet-wifi" aria-labelledby="sheet-wifi-title">',
    );
    expect(html).toContain('<dialog class="sheet" id="sheet-directions"');
    expect(html).toContain('aria-label="Cerrar"');
  });

  it("puts the language button with the current language and a menu in the bar", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(html).toContain('popoverTarget="lang-menu"');
    expect(html).toMatch(/aria-label="Idioma: Español\. Cambiar idioma"/);
    expect(html).toMatch(/<span class="menu-item" aria-current="true" lang="es">Español/);
    expect(html).toMatch(
      /<a class="menu-item" href="[^"]+\/en" hrefLang="en" lang="en" data-switch-locale="en">English<\/a>/,
    );
    expect(html).toContain('aria-label="Emergencia"');
  });

  it("renders locked fields as placeholders with their label and every state text for the script", () => {
    const html = render(base, "00000000-0000-4000-8000-000000000001");
    expect(html).toContain('data-field-id="00000000-0000-4000-8000-0000000000f1"');
    expect(html).toContain("Código de la caja");
    expect(html).toContain("Los códigos aparecen solo con tu enlace de estadía.");
    expect(html).toContain("Tus datos de acceso también están en los mensajes de tu reserva.");
    expect(html).toContain('id="guest-texts"');
    expect(html).toContain("Disponible desde el {date}.");
  });

  it("shows a public Wi-Fi password with Copy, and 'Ask your host' for a field without a value", () => {
    const guide: GuestGuide = {
      ...base,
      wifi: { fieldId: "00000000-0000-4000-8000-0000000000f1", password: "PalmeraAzul77" },
    };
    expect(render(guide, "00000000-0000-4000-8000-000000000001")).toContain(
      'data-copy="PalmeraAzul77"',
    );
    const unset: GuestGuide = {
      ...base,
      lockedFields: base.lockedFields.map((field) => ({ ...field, set: false })),
    };
    const html = render(unset, "00000000-0000-4000-8000-000000000001");
    expect(html).toContain("Pregúntale a tu anfitrión.");
    expect(html).not.toContain("data-field-id");
  });

  it("discloses benefits, marks untranslated items, and keeps links safe", () => {
    const guide: GuestGuide = {
      ...base,
      sections: [
        {
          id: "00000000-0000-4000-8000-000000000009",
          kind: "local_recommendations",
          title: null,
          items: [
            {
              id: "00000000-0000-4000-8000-000000000901",
              kind: "recommendation",
              language: "es",
              translated: true,
              doc: null,
              recommendation: {
                name: "Soda La Palma",
                category: "restaurant",
                url: "javascript:alert(1)",
                address: null,
                benefit: true,
                benefitKind: "commission",
                personalTip: false,
              },
            },
            {
              id: "00000000-0000-4000-8000-000000000902",
              kind: "text",
              language: "en",
              translated: false,
              doc: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [
                      {
                        type: "text",
                        text: "Menu",
                        marks: [{ type: "link", attrs: { href: "https://example.com/menu" } }],
                      },
                      { type: "text", text: " <script>alert(1)</script>" },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const html = render(guide, "00000000-0000-4000-8000-000000000009");
    expect(html).toContain(
      "Tu anfitrión podría recibir una comisión u otro beneficio de este lugar.",
    );
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain(
      'href="https://example.com/menu" rel="noopener noreferrer nofollow" target="_blank"',
    );
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("Todavía no está traducido.");
    expect(html).toContain('lang="en"');
  });

  it("hides the language switch when the guide has one language", () => {
    const html = render({ ...base, languages: ["es"] });
    expect(html).not.toContain("data-switch-locale");
  });

  it("has no Nearby tab: the tab bar holds Home, Extras, and Ask (spec 025 FR-011)", async () => {
    for (const locale of ["es", "en"] as const) {
      const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/${locale}`))).text();
      const tabbar = /<nav class="tabbar"[^>]*>(.*?)<\/nav>/s.exec(html)?.[1] ?? "";
      const tabs = tabbar.match(/<(?:a|button)[^>]*class="tab[^"]*"[^>]*>/g) ?? [];
      expect(tabs).toHaveLength(3);
      expect(tabs[0]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}"`);
      expect(tabs[1]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}/extras"`);
      expect(tabs[2]).toContain('id="ask"');
      expect(tabbar).not.toMatch(/Cerca|Nearby|Explor/);
      expect(html).not.toContain("/explore");
    }
  });

  it("shows a host recommendation in its guide section (spec 025 FR-011)", async () => {
    const section = base.sections.find((candidate) => candidate.kind === "local_recommendations");
    expect(section).toBeDefined();
    const handle = fixtureHandler();
    const home = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(home).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/${section!.id}"`);
    expect(home).toContain('<span class="row-title">Recomendaciones</span>');
    const page = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es/${section!.id}`))).text();
    expect(page).toContain(
      '<div class="card recommendation"><h3 class="recommendation-name">Soda de ejemplo</h3>',
    );
    expect(page).toContain("Recomendación personal de tu anfitrión");
    const english = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/en/${section!.id}`))).text();
    expect(english).toContain('<h3 class="recommendation-name">Sample diner</h3>');
  });

  it("shows the emergency number with a call link", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/en/emergency`))).text();
    expect(html).toContain('href="tel:911"');
    expect(html).toContain("Call 911");
  });
});
