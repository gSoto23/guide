import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { StayBenefitCode } from "@guidesk/contracts";
import { BenefitCodeBlock } from "../components/calendar/benefit-code-block";

const LIVE: StayBenefitCode = {
  code: "LF-7Q4M-2HXP",
  state: "active",
  validUntil: "2026-12-14",
  extendedUntil: null,
  maxExtension: "2027-01-13",
  canExtend: true,
};

function render(code: StayBenefitCode): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(BenefitCodeBlock, {
        locale: "es",
        stayId: "s1",
        propertyId: "p1",
        checkoutDate: "2026-12-14",
        code,
        formatDay: (date: string) => `día ${date}`,
        onChange: () => undefined,
      }),
    }),
  );
}

describe("the stay's Benefits code block (spec 028 US6, T042)", () => {
  it("shows the code, its state and last day, and «Extender» for owners and admins", () => {
    const html = render(LIVE);
    expect(html).toContain("Código Guidesk Benefits");
    expect(html).toContain('translate="no">LF-7Q4M-2HXP</span>');
    expect(html).toContain("Vigente");
    expect(html).toContain("Vale hasta el día 2026-12-14");
    expect(html).toContain(">Extender</button>");
    expect(html).not.toContain("Extendido hasta");
  });

  it("shows the extension, and no «Extender» for agents", () => {
    const html = render({
      ...LIVE,
      extendedUntil: "2026-12-20",
      validUntil: "2026-12-20",
      canExtend: false,
    });
    expect(html).toContain("Vale hasta el día 2026-12-20");
    expect(html).toContain("Extendido hasta el día 2026-12-20");
    expect(html).not.toContain("Extender</button>");
  });

  it("says why a stay has no code, linking to «Editar datos de la casa» when that helps", () => {
    const noDistrict = render({ missing: "no_district" });
    expect(noDistrict).toContain("La casa no tiene distrito");
    expect(noDistrict).toContain('href="/es/properties/p1/details"');
    expect(noDistrict).not.toContain("Extender");

    const block = render({ missing: "not_a_stay" });
    expect(block).toContain("Es un bloqueo o una estadía repetida");
    expect(block).not.toContain("/details");
  });
});
