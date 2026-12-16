import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { PropertyDetail } from "@guidesk/contracts";
import { SetupSteps } from "../components/properties/setup-steps";

function render(property: Partial<PropertyDetail>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(SetupSteps, {
        locale: "es",
        property: { id: "p1", ...property } as PropertyDetail,
      }),
    }),
  );
}

describe("setup steps (spec 036a FR-029)", () => {
  it("lists every step while none is done", () => {
    const html = render({ setupStatus: "to_confirm", calendarStatus: "none" });
    expect(html).not.toContain("de 4 listos");
    expect(html).not.toMatch(/<ol[^>]*hidden/);
    expect(html).toMatch(/class="button button-primary"[^>]*>Completar datos</);
  });

  it("folds into «N de 4 listos» with the next action once a step is done", () => {
    const html = render({
      setupStatus: "ready",
      calendarStatus: "none",
      guide: { completeness: 40, status: "draft" } as PropertyDetail["guide"],
    });
    expect(html).toContain("1 de 4 listos");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/<ol[^>]*hidden/);
    expect(html).toMatch(/class="button button-primary"[^>]*>Armar mi guía</);
    expect(html.match(/button-primary/g)).toHaveLength(1);
  });

  it("goes away once the guide is published, with or without a calendar (2026-12-16)", () => {
    expect(
      render({
        setupStatus: "ready",
        calendarStatus: "none",
        guide: { completeness: 49, status: "published" } as PropertyDetail["guide"],
      }),
    ).toBe("");
  });
});
