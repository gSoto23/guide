import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { ProviderAccess, ProviderBusiness } from "@guidesk/contracts";
import { bookingDay } from "../components/provider/bookings-panel";
import { dayTimeText } from "../components/provider/day-time";
import { PendingRows } from "../components/provider/pending-rows";
import {
  ProviderContext,
  type ProviderContextValue,
} from "../components/provider/provider-context";
import { SumRows } from "../components/provider/sum-rows";
import { ProviderWelcome } from "../components/provider/welcome";
import { formatAgo, formatMonthTitle, formatWeekdayShort } from "../lib/provider/format";
import { codeFromQr } from "../lib/provider/scan";

/** The panel's screens as the founder's mockups of 2026-12-21 draw them (spec 039). */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const TZ = "America/Costa_Rica";
const NOW = new Date("2026-12-21T20:00:00Z"); // 14:00 in Costa Rica

const BUSINESS: ProviderBusiness = {
  businessId: "b0000000-0000-4000-8000-000000000001",
  name: "Tienda Prueba",
  category: "souvenirs",
  zoneName: "Santa Teresa",
  country: "CR",
  status: "active",
  role: "cashier",
  offer: { guestDiscountBp: 1000, conditionEs: "En la tienda", conditionEn: null },
  isShop: true,
  lock: null,
  timeZone: TZ,
  takesBookings: false,
  bookingsToAnswer: 0,
  hasBookings: false,
};

const ACCESS: ProviderAccess = {
  accessId: "a0000000-0000-4000-8000-000000000001",
  businessId: BUSINESS.businessId,
  businessName: BUSINESS.name,
  category: BUSINESS.category,
  zoneName: BUSINESS.zoneName,
  country: BUSINESS.country,
  role: "cashier",
  businessStatus: "active",
  welcomed: true,
};

const CONTEXT: ProviderContextValue = {
  locale: "es",
  accesses: [ACCESS],
  access: ACCESS,
  business: BUSINESS,
  person: { name: "Ana Prueba", email: "ana@example.com" },
  contactEmail: null,
  switchBusiness: () => undefined,
  refresh: async () => undefined,
};

function render(node: ReactNode): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: TZ,
      now: NOW,
      children: createElement(ProviderContext.Provider, { value: CONTEXT }, node),
    }),
  );
}

const t = (namespace: string) =>
  createTranslator({ locale: "es", messages: es, namespace: namespace as never }) as unknown as (
    key: string,
    values?: Record<string, string>,
  ) => string;

describe("the business's welcome (spec 039, drawing 13)", () => {
  it("says the receipt photo is optional, as registering a purchase is (FR-030)", () => {
    const html = render(createElement(ProviderWelcome));
    expect(html).toContain(
      "<li>Aplicas tu descuento y registras la compra; la foto del recibo es opcional.</li>",
    );
    expect(html).not.toContain("con la foto de la factura");
  });
});

describe("«Escanear código» (spec 039)", () => {
  it("reads the guest's link, the result page's address or a bare code, and nothing else", () => {
    expect(codeFromQr("https://guidesk.app/v/lf-7k3q-m9p2")).toBe("LF-7K3Q-M9P2");
    expect(codeFromQr("https://guidesk.app/es/provider/validate/LF-7K3Q-M9P2/")).toBe(
      "LF-7K3Q-M9P2",
    );
    expect(codeFromQr(" LF-7K3Q-M9P2 ")).toBe("LF-7K3Q-M9P2");
    expect(codeFromQr("https://guidesk.app/es/guide/abc")).toBeNull();
    expect(codeFromQr("javascript:alert(1)")).toBeNull();
    expect(codeFromQr("WIFI:S:Casa;T:WPA;P:secreto;;")).toBeNull();
    expect(codeFromQr("")).toBeNull();
  });
});

describe("days and times as the business lives them", () => {
  it("says «Hoy», «Ayer» or the day before the time", () => {
    const when = t("provider.when");
    expect(dayTimeText(when, "es", "2026-12-21T20:31:00Z", TZ, NOW)).toMatch(/^Hoy, 14:31/);
    expect(dayTimeText(when, "es", "2026-12-20T23:05:00Z", TZ, NOW)).toMatch(/^Ayer, 17:05/);
    expect(dayTimeText(when, "es", "2026-12-18T15:00:00Z", TZ, NOW)).toMatch(/^18 dic, 09:00/);
  });

  it("names a booking's day: today, tomorrow, or its weekday and number", () => {
    const bookings = t("provider.bookings");
    expect(bookingDay(bookings, "es", { date: "2026-12-22", time: "15:00" }, "2026-12-21")).toMatch(
      /^Mañana, 15:00/,
    );
    expect(bookingDay(bookings, "es", { date: "2026-12-24", time: null }, "2026-12-21")).toBe(
      "Jueves 24",
    );
    expect(bookingDay(bookings, "es", { date: "2026-12-21", time: null }, "2026-12-21")).toBe(
      "Hoy",
    );
    expect(formatWeekdayShort("es", "2026-12-23")).toBe("mié");
  });

  it("says how long ago a booking arrived, and months as titles", () => {
    expect(formatAgo("es", "2026-12-21T19:40:00Z", NOW.getTime())).toBe("hace 20 min");
    expect(formatAgo("es", "2026-12-21T17:00:00Z", NOW.getTime())).toBe("hace 3 h");
    expect(formatMonthTitle("es", "2026-11")).toBe("Noviembre 2026");
  });
});

describe("the panel's rows", () => {
  it("opens a pending code's purchase by a full page load, on the validation's own page", () => {
    // The row says «Hoy» against the clock, so the test fixes the day.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const html = render(
      createElement(PendingRows, {
        items: [
          {
            validationId: "9b1f0c3e-2a4d-4e6f-8a1b-3c5d7e9f1a2b",
            code: "LF-5HN-P8RC",
            createdAt: "2026-12-21T20:31:00Z",
            registrableUntil: "2026-12-22T20:31:00Z",
          },
        ],
      }),
    );
    expect(html).toContain(
      'href="/es/provider/validate/LF-5HN-P8RC?v=9b1f0c3e-2a4d-4e6f-8a1b-3c5d7e9f1a2b"',
    );
    expect(html).toContain("Hoy, 14:31");
    // The button's name starts with its visible text, then says which code (WCAG 2.5.3).
    expect(html).toContain('Registrar<span class="visually-hidden"> LF-5HN-P8RC</span>');
  });

  it("lays out a label and its value", () => {
    expect(
      render(createElement(SumRows, { rows: [{ label: "El huésped paga", value: "₡14 400" }] })),
    ).toBe(
      '<dl class="provider-sum-rows"><div><dt>El huésped paga</dt><dd>₡14 400</dd></div></dl>',
    );
  });
});
