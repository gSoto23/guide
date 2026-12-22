import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { BusinessDetail, OfferVersion } from "@guidesk/contracts";
import { closedAllWeek } from "@guidesk/domain";
import { OfferCard } from "../components/admin/offer-editor";
import {
  costaRicaInstant,
  formBusinessPaysBp,
  offerBody,
  offerForm,
  offerFormErrors,
  type OfferFormState,
} from "../lib/admin/offers";

function version(overrides: Partial<OfferVersion>): OfferVersion {
  return {
    id: "o1",
    guestDiscountBp: 1000,
    guideskCommissionBp: 300,
    hostCommissionBp: 200,
    businessPaysBp: 500,
    conditionEs: "En consumo de comida y bebida, no aplica a licores",
    conditionEn: null,
    validFrom: "2026-12-01T15:00:00.000Z",
    validTo: null,
    state: "current",
    ...overrides,
  };
}

function render(offers: OfferVersion[]): string {
  const detail = {
    id: "b1",
    name: "Soda La Ceiba",
    hours: closedAllWeek(),
    offers,
    accesses: [],
  } as unknown as BusinessDetail;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(OfferCard, {
        locale: "es",
        detail,
        onSaved: () => undefined,
        onConflict: () => undefined,
      }),
    }),
  );
}

const FORM: OfferFormState = {
  guestDiscount: "10",
  guideskCommission: "3",
  hostCommission: "2,5",
  conditionEs: "En consumo de comida",
  conditionEn: "",
  startsLater: false,
  startsAt: "",
};

/** The offer card and editor (spec 027 T036, FR-021 to FR-024). */
describe("offer editor", () => {
  it("reads the current offer in three tiles and «El comercio paga», with a decimal comma", () => {
    const html = render([
      version({ hostCommissionBp: 250, businessPaysBp: 550, conditionEn: "Food and drinks only" }),
    ]);
    const text = html.replaceAll(/<[^<>]*>/g, " ").replaceAll(/\s+/g, " ");
    expect(text).toContain("10 % descuento al huésped");
    expect(text).toContain("3 % para Guidesk");
    expect(text).toContain("2,5 % para el anfitrión");
    expect(text).toMatch(
      /El comercio paga 5,5 % de cada compra\. Vigente desde el \d+ \w+ \d{4}\./,
    );
    // Spec 039 review: the condition and its English text are two lines, not one run of text.
    expect(html).toContain(
      '<p class="muted">En consumo de comida y bebida, no aplica a licores</p>',
    );
    expect(html).toContain(
      '<p class="muted">En inglés: <span lang="en">Food and drinks only</span></p>',
    );
    expect(html).toContain("Cambiar oferta");
  });

  it("shows a scheduled version as «Programada» and lists «Versiones anteriores»", () => {
    const html = render([
      version({ id: "o3", state: "scheduled", validFrom: "2027-01-01T06:00:00.000Z" }),
      version({ id: "o2", validFrom: "2026-12-05T15:00:00.000Z", hostCommissionBp: 250 }),
      version({
        id: "o1",
        state: "previous",
        validTo: "2026-12-05T15:00:00.000Z",
      }),
    ]);
    expect(html).toContain("Programada");
    expect(html).toContain("Cancelar la programada");
    expect(html).toContain("Versiones anteriores (1)");
    expect(html).toMatch(/Del .+ al .+/);
  });

  it("says there is no offer yet and offers to add one", () => {
    const html = render([]);
    expect(html).toContain("Sin oferta todavía");
    expect(html).toContain("Agregar oferta");
  });

  it("sums the commissions live and names each broken rule", () => {
    expect(formBusinessPaysBp(FORM)).toBe(550);
    expect(formBusinessPaysBp({ ...FORM, hostCommission: "" })).toBeNull();
    expect(offerFormErrors(FORM)).toEqual({});
    expect(offerFormErrors({ ...FORM, guestDiscount: "0" })).toEqual({
      guestDiscountBp: ["discount_min"],
    });
    expect(offerFormErrors({ ...FORM, guestDiscount: "100,01" })).toEqual({
      guestDiscountBp: ["discount_max"],
    });
    expect(offerFormErrors({ ...FORM, hostCommission: "2,555" })).toEqual({
      hostCommissionBp: ["format"],
    });
    expect(offerFormErrors({ ...FORM, guideskCommission: "-1" })).toEqual({
      guideskCommissionBp: ["commission_min"],
    });
    expect(offerFormErrors({ ...FORM, guestDiscount: "-5" })).toEqual({
      guestDiscountBp: ["discount_min"],
    });
    expect(offerFormErrors({ ...FORM, hostCommission: "-x" })).toEqual({
      hostCommissionBp: ["format"],
    });
    expect(offerFormErrors({ ...FORM, guideskCommission: "0", hostCommission: "0" })).toEqual({
      commissions: ["commissions_sum_min"],
    });
    expect(offerFormErrors({ ...FORM, guideskCommission: "30", hostCommission: "20,01" })).toEqual({
      commissions: ["commissions_sum_max"],
    });
    expect(offerFormErrors({ ...FORM, conditionEs: "  " })).toEqual({ conditionEs: ["required"] });
    const now = new Date("2026-12-09T12:00:00Z");
    expect(
      offerFormErrors({ ...FORM, startsLater: true, startsAt: "2026-12-01T08:00" }, now),
    ).toEqual({ validFrom: ["in_past"] });
    expect(offerFormErrors({ ...FORM, startsLater: true }, now)).toEqual({
      validFrom: ["required"],
    });
    // 05:59 in Costa Rica is 11:59 UTC, still before now; 06:01 is after it.
    expect(
      offerFormErrors({ ...FORM, startsLater: true, startsAt: "2026-12-09T05:59" }, now),
    ).toEqual({ validFrom: ["in_past"] });
    expect(
      offerFormErrors({ ...FORM, startsLater: true, startsAt: "2026-12-09T06:01" }, now),
    ).toEqual({});
  });

  it("reads a scheduled start as Costa Rica time, whatever the browser's zone", () => {
    expect(costaRicaInstant("2027-01-01T00:00")?.toISOString()).toBe("2027-01-01T06:00:00.000Z");
    expect(costaRicaInstant("2027-01-01T00:00:30")?.toISOString()).toBe("2027-01-01T06:00:30.000Z");
    expect(costaRicaInstant("")).toBeNull();
    expect(costaRicaInstant("2027-13-01T00:00")).toBeNull();
    expect(
      offerBody({ ...FORM, startsLater: true, startsAt: "2027-01-01T08:30" }, null)?.validFrom,
    ).toBe("2027-01-01T14:30:00.000Z");
    expect(offerBody({ ...FORM, hostCommission: "x" }, null)).toBeNull();
  });

  it("sends basis points, a blank English condition as null, and the current offer it saw", () => {
    expect(offerBody(FORM, "o1")).toEqual({
      guestDiscountBp: 1000,
      guideskCommissionBp: 300,
      hostCommissionBp: 250,
      conditionEs: "En consumo de comida",
      conditionEn: null,
      latestOfferId: "o1",
    });
    expect(offerForm(version({ hostCommissionBp: 250 }), "es")).toMatchObject({
      guestDiscount: "10",
      hostCommission: "2,5",
    });
    expect(offerForm(version({ hostCommissionBp: 250 }), "en").hostCommission).toBe("2.5");
  });
});
