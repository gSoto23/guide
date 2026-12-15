import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { NextPayment } from "../components/earnings/next-payment";
import { earningsMonths, earningStatusClass } from "../lib/earnings";

/** H12 helpers (spec 031 US3): the month picker and the status pills by meaning (UI plan §5.3). */
describe("earnings helpers", () => {
  it("offers this month and the 11 before it, newest first", () => {
    const months = earningsMonths("2027-01-15");
    expect(months).toHaveLength(12);
    expect(months.slice(0, 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
    expect(months.at(-1)).toBe("2026-02");
  });

  it("shows paid as success, passing to the next payout as neutral, the rest as waiting", () => {
    expect(earningStatusClass("paid")).toBe("badge badge-success");
    expect(earningStatusClass("rolls_over")).toBe("badge badge-neutral");
    for (const status of ["waiting", "scheduled", "frozen", "undated"] as const) {
      expect(earningStatusClass(status)).toBe("badge badge-waiting");
    }
  });
});

describe("«Próximo pago» (spec 035 FR-026)", () => {
  const render = (next: Parameters<typeof NextPayment>[0]["next"]) =>
    renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        timeZone: "America/Costa_Rica",
        children: createElement(NextPayment, { locale: "es", next }),
      }),
    ).replaceAll("\u00a0", " ");

  it("reads a balance under the minimum as one line over a bar towards ₡5 000", () => {
    const html = render({ amountCrc: 2200, payoutOn: "2026-12-26", rollsOver: true });
    expect(html).toContain("acumulados · se paga al llegar a ₡5 000");
    expect(html).toMatch(/<progress[^>]*max="5000"[^>]*value="2200"/);
    expect(html).toContain('aria-label="Avance hacia el pago mínimo de ₡5 000"');
  });

  it("gives the date once the minimum is reached, and a plain line with nothing due", () => {
    expect(render({ amountCrc: 7300, payoutOn: "2026-12-26", rollsOver: false })).toBe(
      "el 26 de diciembre",
    );
    expect(render(null)).toBe("Aún no hay pagos programados");
  });
});
