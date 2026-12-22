import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { ProviderValidationView } from "@guidesk/contracts";
import { codeForPath } from "../components/provider/code-entry";
import {
  CodeStats,
  resultActions,
  ValidBanner,
  ValidationProblem,
  ValidationResult,
} from "../components/provider/validation-result";
import { purchaseHref } from "../lib/provider/purchase";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

const NOW = Date.parse("2026-12-14T18:00:00Z");

const VALID: ProviderValidationView = {
  validationId: "9b1f0c3e-2a4d-4e6f-8a1b-3c5d7e9f1a2b",
  createdAt: "2026-12-14T17:00:00Z",
  result: "valid",
  code: "LF-7K3Q-M9P2",
  validUntil: "2026-12-16",
  lastDay: null,
  firstDay: null,
  place: { zoneName: "La Fortuna", country: "CR" },
  offer: {
    guestDiscountBp: 1000,
    conditionEs: "En consumo en el local",
    conditionEn: null,
  },
  balance: null,
  purchase: null,
  redemption: null,
  registrableUntil: "2026-12-15T17:00:00Z",
  booking: null,
};

const invalid = (patch: Partial<ProviderValidationView>): ProviderValidationView => ({
  ...VALID,
  validUntil: null,
  place: null,
  offer: null,
  registrableUntil: null,
  ...patch,
});

function render(node: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: node,
    }),
  );
}

const TZ = "America/Costa_Rica";

const result = (view: ProviderValidationView, out = false) =>
  render(createElement(ValidationResult, { view, locale: "es", timeZone: TZ, out, now: NOW }));

const banner = (view: ProviderValidationView) =>
  render(
    createElement("div", null, [
      createElement(ValidBanner, { key: "banner", view, locale: "es", timeZone: TZ, now: NOW }),
      createElement(CodeStats, { key: "stats", view, locale: "es" }),
    ]),
  );

describe("the validation result (spec 029 FR-011, FR-012)", () => {
  it("shows a valid code over its purchase: the code, its last day, place and discount (spec 039)", () => {
    const html = banner(VALID);
    expect(html).toContain("Código válido");
    expect(html).toContain("LF-7K3Q-M9P2");
    expect(html).toContain("Vale hasta el 16 dic · La Fortuna");
    expect(html).toContain("Descuento");
    expect(html).toContain("10");
    // No balance at a business that isn't a shop.
    expect(html).not.toContain("Puntos del huésped");
    expect(banner({ ...VALID, offer: null, balance: 84 })).toContain("Puntos del huésped");
    // The purchase is registered on the validation's own page (spec 039: code and purchase together).
    expect(purchaseHref("es", "LF-7K3Q-M9P2", VALID.validationId)).toBe(
      `/es/provider/validate/LF-7K3Q-M9P2?v=${VALID.validationId}`,
    );
    // Once it takes no purchase, the result says why and keeps the facts.
    const registered = result({
      ...VALID,
      purchase: { purchaseId: "p" } as ProviderValidationView["purchase"],
    });
    expect(registered).toContain("16 dic");
    expect(registered).toContain("La Fortuna");
    expect(registered).toContain("Sin el nombre del huésped");
    expect(registered).not.toContain("/redeem");
  });

  it("explains expired, not yet valid, another country, revoked and unknown", () => {
    expect(result(invalid({ result: "expired", lastDay: "2026-12-12" }))).toContain(
      "Venció el 12 dic: sin descuento",
    );
    expect(result(invalid({ result: "not_yet_valid", firstDay: "2026-12-20" }))).toContain(
      "Vale desde el 20 dic",
    );
    expect(result(invalid({ result: "other_country" }))).toContain("otro país");
    expect(result(invalid({ result: "revoked" }))).toContain("ya no vale");
    const unknown = result(invalid({ result: "unknown", code: null }));
    expect(unknown).toContain("No encontramos ese código");
    for (const html of [unknown, result(invalid({ result: "expired", lastDay: "2026-12-12" }))]) {
      expect(html).toContain("No es válido");
      expect(html).not.toContain("/purchase");
    }
  });

  it("names the refusal in a status pill: not yet valid waits, the rest are danger (UI plan §5.3)", () => {
    const early = result(invalid({ result: "not_yet_valid", firstDay: "2026-12-20" }));
    expect(early).toContain("provider-result is-waiting");
    expect(early).toContain('<span class="badge badge-waiting">No válido aún</span>');
    const expired = result(invalid({ result: "expired", lastDay: "2026-12-12" }));
    expect(expired).toContain("provider-result is-invalid");
    expect(expired).toContain('<span class="badge badge-danger">Vencido</span>');
    expect(result(invalid({ result: "unknown", code: null }))).toContain(
      '<span class="badge badge-danger">No existe</span>',
    );
    expect(result(VALID)).not.toContain("badge-");
  });

  it("offers redeeming at a shop, and nothing once registered, out or after 24 hours", () => {
    const shop = { ...VALID, offer: null, balance: 120 };
    expect(result(shop)).toContain("Tiene 120 puntos");
    expect(resultActions(shop, false, NOW)).toEqual({
      windowClosed: false,
      register: false,
      redeem: true,
    });
    const registered = {
      ...VALID,
      purchase: { purchaseId: "p" } as ProviderValidationView["purchase"],
    };
    expect(resultActions(registered, false, NOW).register).toBe(false);
    expect(result(registered)).toContain("Compra registrada con esta validación");
    expect(resultActions(VALID, true, NOW).register).toBe(false);
    const late = Date.parse("2026-12-15T17:00:01Z");
    expect(resultActions(VALID, false, late)).toEqual({
      windowClosed: true,
      register: false,
      redeem: false,
    });
    expect(
      render(
        createElement(ValidationResult, {
          view: VALID,
          locale: "es",
          timeZone: TZ,
          out: false,
          now: late,
        }),
      ),
    ).toContain("Pasaron más de 24 horas");
  });

  it("shows the booking it is tied to (spec 030 FR-024)", () => {
    const bookingId = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const today = { ...VALID, booking: { bookingId, date: "2026-12-14", time: "19:00" } };
    expect(result(today)).toContain("Reserva aquí: hoy 19:00");
    const anyTime = { ...VALID, booking: { bookingId, date: "2026-12-14", time: null } };
    expect(result(anyTime)).toContain("Reserva aquí: hoy<");
    const yesterday = { ...VALID, booking: { bookingId, date: "2026-12-13", time: "19:00" } };
    expect(result(yesterday)).toContain("Reserva aquí: 13 dic · 19:00");
    expect(result(VALID)).not.toContain("Reserva aquí");
  });

  it("registers a booking validation after the code ended, without redeeming (R2)", () => {
    const booking: ProviderValidationView = {
      ...VALID,
      result: "booking",
      validUntil: null,
      lastDay: "2026-12-13",
      balance: 120,
      booking: {
        bookingId: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
        date: "2026-12-13",
        time: null,
      },
    };
    const html = banner(booking);
    expect(html).toContain("Válido por la reserva");
    expect(html).toContain("venció el 13 dic: vale solo para registrar esta reserva");
    expect(html).toContain("Reserva aquí: 13 dic");
    expect(html).not.toContain("Puntos del huésped");
    expect(resultActions(booking, false, NOW)).toEqual({
      windowClosed: false,
      register: true,
      redeem: false,
    });
  });

  it("says why there is no answer: no signal, a limit, a lock or a pause", () => {
    const problem = (code: string, until?: string | null) =>
      render(
        createElement(ValidationProblem, {
          problem: { status: 429, code, until },
          locale: "es",
          timeZone: "America/Costa_Rica",
          onRetry: () => undefined,
        }),
      );
    const network = problem("network");
    expect(network).toContain("Sin conexión");
    expect(network).toContain("Reintentar");
    const locked = problem("access_locked", "2026-12-14T18:30:00Z");
    expect(locked).toMatch(/a las 12:30/);
    expect(locked).not.toContain("Reintentar");
    expect(problem("business_paused", null)).toContain("Guidesk lo revisará contigo");
    expect(problem("rate_limited")).toContain("Demasiadas validaciones");
    expect(problem("business_out")).toContain("fuera de la red");
  });
});

describe("the typed code in the result page's path", () => {
  it("keeps letters, digits and dashes, upper case, at most 40", () => {
    expect(codeForPath(" lf 7k3q–m9p2 ")).toBe("LF7K3QM9P2");
    expect(codeForPath("LF-7K3Q-M9P2")).toBe("LF-7K3Q-M9P2");
    expect(codeForPath("../../x")).toBe("X");
    expect(codeForPath("   ")).toBe("");
    expect(codeForPath("A".repeat(60))).toHaveLength(40);
  });
});
