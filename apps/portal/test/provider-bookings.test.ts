import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import type { ProviderBookingView } from "@guidesk/contracts";
import { ApiError } from "../lib/api";
import { formatClock } from "../lib/provider/format";
import { readReturnTo, rememberReturnTo } from "../lib/sign-in-email";
import {
  currentProviderDestination,
  providerDestinations,
} from "../components/provider/destinations";
import { BookingFacts } from "../components/provider/booking-detail";
import { bookingRefusal, bookingStatusText } from "../components/provider/booking-text";
import { ToAnswerCount } from "../components/provider/provider-shell";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/es/provider/bookings" }));

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function render(node: ReturnType<typeof createElement>, locale: "es" | "en" = "es"): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "es" ? es : en,
      timeZone: "America/Costa_Rica",
      children: node,
    }),
  );
}

const ID = "6f1c2e3d-4b5a-4c6d-8e7f-9a0b1c2d3e4f";
const TOKEN = "A".repeat(42) + "g";

const VIEW: ProviderBookingView = {
  id: ID,
  date: "2026-12-13",
  time: "19:00",
  party: 4,
  status: "pending",
  past: false,
  arrivedAt: "2026-12-12T21:05:00Z",
  proposal: null,
  note: "Mesa afuera, por favor",
  code: "LF-7K3Q-M9P2",
  codeValidUntil: "2026-12-14",
  reason: null,
  answeredAt: null,
  actions: ["confirm", "propose", "decline"],
  asks: { time: true, party: true },
};

const t = (messages: typeof es) => (key: string, values?: Record<string, string | number>) => {
  let text = key
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)[part],
      messages.provider.bookings,
    ) as string;
  for (const [name, value] of Object.entries(values ?? {})) {
    text = text.replace(`{${name}}`, String(value));
  }
  return text;
};

describe("the «Reservas» tab (spec 030 FR-010)", () => {
  it("shows for a business that takes bookings or has some to see, between Compras and Estado", () => {
    const tabs = (role: "owner" | "cashier", takesBookings: boolean, hasBookings = false) =>
      providerDestinations({ role, takesBookings, hasBookings }).map((item) => item.id);
    expect(tabs("owner", true)).toEqual(["validate", "purchases", "bookings", "statement"]);
    expect(tabs("owner", false)).toEqual(["validate", "purchases", "statement"]);
    // Spec 039 review: bookings off, but upcoming ones still to see.
    expect(tabs("owner", false, true)).toEqual(["validate", "purchases", "bookings", "statement"]);
    expect(tabs("cashier", false, true)).toEqual(["validate", "purchases", "bookings"]);
    // A Caja answers bookings too (§7.1), but never sees Estado.
    expect(tabs("cashier", true)).toEqual(["validate", "purchases", "bookings"]);
    expect(currentProviderDestination("/es/provider/bookings")).toBe("bookings");
    expect(currentProviderDestination(`/en/provider/bookings/${ID}`)).toBe("bookings");
    expect(currentProviderDestination(`/es/provider/bookings/link/${TOKEN}`)).toBe("bookings");
    expect(currentProviderDestination("/es/provider/bookingsx")).toBeNull();
  });

  it("counts the bookings to answer, in words for a screen reader, and hides at zero", () => {
    const three = render(createElement(ToAnswerCount, { count: 3 }));
    expect(three).toContain(">3<");
    expect(three).toContain("3 reservas por responder");
    expect(render(createElement(ToAnswerCount, { count: 1 }), "en")).toContain(
      "1 booking to answer",
    );
    expect(render(createElement(ToAnswerCount, { count: 0 }))).toBe("");
  });
});

describe("the return path after sign-in (T039)", () => {
  it("accepts the bookings list, a booking and the WhatsApp link, and nothing else", () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    for (const path of [
      "/es/provider/bookings",
      `/en/provider/bookings/${ID}`,
      `/es/provider/bookings/link/${TOKEN}`,
    ]) {
      rememberReturnTo(path);
      expect(readReturnTo()).toBe(path);
    }
    for (const path of [
      "/es/provider/bookings/",
      "/es/provider/bookings/not-a-uuid",
      `/es/provider/bookings/${ID.toUpperCase()}`,
      `/es/provider/bookings/link/${TOKEN}A`,
      "/es/provider/bookings/link/short",
      `/es/provider/bookings/${ID}/confirm`,
    ]) {
      sessionStorage.removeItem("guidesk.returnTo");
      rememberReturnTo(path);
      expect(readReturnTo(), path).toBeNull();
    }
  });
});

describe("the booking page (spec 030 P6, FR-012)", () => {
  it("shows the date, people, note, code and its last day, and never the guest's name", () => {
    const html = render(
      createElement(BookingFacts, {
        view: VIEW,
        locale: "es",
        timeZone: "America/Costa_Rica",
        titleId: "booking",
        now: new Date("2026-12-12T22:00:00Z"),
      }),
    );
    expect(html).toContain(
      `Reserva nueva · Llegó por WhatsApp hoy a las ${formatClock("es", "15:05")}`,
    );
    expect(html).toContain(`13 dic · ${formatClock("es", "19:00")}`);
    expect(html).toContain("4 personas");
    expect(html).toContain("Mesa afuera, por favor");
    expect(html).toContain("LF-7K3Q-M9P2");
    expect(html).toContain("Vale hasta 14 de diciembre");
    expect(html).toContain("Sin el nombre del huésped");
    expect(html).not.toMatch(/<input|name="|nombre del huésped:|guest's name:/i);
  });

  it("names a proposal, an unconfirmed booking and a past one by meaning", () => {
    const es7 = t(es);
    expect(
      bookingStatusText(es7, "es", {
        ...VIEW,
        status: "proposed",
        proposal: { date: "2026-12-13", time: "13:00" },
      }),
    ).toBe(`Propuesta: ${formatClock("es", "13:00")}`);
    expect(
      bookingStatusText(es7, "es", {
        ...VIEW,
        status: "proposed",
        proposal: { date: "2026-12-14", time: null },
      }),
    ).toBe("Propuesta: 14 dic");
    expect(bookingStatusText(es7, "es", { ...VIEW, status: "unconfirmed" })).toBe("Sin confirmar");
    expect(bookingStatusText(es7, "es", { ...VIEW, status: "confirmed", past: true })).toBe(
      "Confirmada, sin compra registrada",
    );
  });

  it("explains each refusal of an answer", () => {
    const es7 = t(es);
    const refused = (problem: Record<string, unknown>) =>
      bookingRefusal(es7, "es", new ApiError({ status: 409, code: "conflict", ...problem }));
    expect(refused({ code: "already_answered", current: "confirmed" })).toBe(
      "Esta reserva ya cambió. Te mostramos cómo quedó.",
    );
    expect(refused({ code: "too_late" })).toBe("Ya pasó la hora de esta reserva.");
    expect(refused({ code: "date_outside_code", lastDay: "2026-12-14" })).toBe(
      "El código del huésped vale hasta el 14 de diciembre.",
    );
    expect(
      refused({ status: 422, code: "validation_failed", fields: { time: ["required"] } }),
    ).toBe("Elige una hora.");
    expect(refused({ status: 404, code: "not_found" })).toBe("No encontramos esta reserva.");
    expect(refused({ status: 0, code: "network" })).toBe("Necesitas conexión para responder.");
    expect(refused({ code: "something_new" })).toBe(
      "No pudimos completar la acción. Inténtalo de nuevo.",
    );
  });
});
