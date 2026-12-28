import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestBenefits, GuestBookingView, GuestGuide } from "@guidesk/contracts";
import { answerErrorText, bookingCard } from "../src/client/my-bookings.js";
import { bookingListTexts, MyBookings } from "../src/components/bookings-list.js";
import { fixtureBenefitsBusiness, fixtureGuide } from "../src/fixtures/guide.js";
import { BenefitsPage } from "../src/pages/benefits-pages.js";
import { BookingPage } from "../src/pages/booking-page.js";
import { translator } from "../src/i18n.js";
import { FIXTURE_PUBLIC_ID } from "./helpers.js";
import { FIXED_ICONS } from "../src/assets.js";

/**
 * Spec 030 US3 (T043): what each booking card says, its tone by meaning (C3) and its answers
 * (R1), and where the list sits (R5). The list itself is filled by the page script after the API
 * checks the stay link; the cached HTML never holds a booking.
 */
const t = translator("es");
const texts = bookingListTexts(t);
const text = (key: string, values: Record<string, string | number> = {}) =>
  (texts[key] ?? "").replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

const booking = (overrides: Partial<GuestBookingView>): GuestBookingView => ({
  id: "00000000-0000-4000-8000-00000000b001",
  businessId: "00000000-0000-4000-8000-0000000000b1",
  businessName: "Soda La Playa",
  date: "2026-12-12",
  time: "19:00",
  party: 2,
  status: "pending",
  reason: null,
  proposal: null,
  createdAt: "2026-12-10T15:00:00.000Z",
  actions: [],
  ...overrides,
});

// Today is 10 December 2026, so the dates read the same whatever year the tests run in (spec 045).
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-10T18:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a booking's card (FR-017)", () => {
  it("names each status with its tone, and a decline is neutral with its reason", () => {
    const cases: [Partial<GuestBookingView>, string, string][] = [
      [{ status: "pending" }, "Pendiente", "waiting"],
      [
        { status: "proposed", proposal: { date: "2026-12-12", time: "20:30" } },
        "Propuesta: 20:30",
        "waiting",
      ],
      [{ status: "confirmed" }, "Confirmada", "done"],
      [{ status: "came" }, "Fuiste", "done"],
      [{ status: "past" }, "Pasada", "closed"],
      [{ status: "unconfirmed" }, "Sin confirmar", "closed"],
      [{ status: "declined", reason: "no_space" }, "No hay espacio", "closed"],
      [{ status: "cancelled", reason: "guest" }, "Cancelada", "closed"],
    ];
    for (const [overrides, status, tone] of cases) {
      expect(bookingCard(booking(overrides), text, "es")).toMatchObject({ status, tone });
    }
    expect(
      bookingCard(booking({ status: "declined", reason: "no_space" }), text, "es").reason,
    ).toBe("El comercio no tiene espacio en ese momento.");
    expect(
      bookingCard(booking({ status: "cancelled", reason: "stay_changed" }), text, "es").reason,
    ).toBe("Tu estadía cambió.");
    expect(bookingCard(booking({ status: "confirmed" }), text, "es").reason).toBe("");
  });

  it("says the day, the time and the people asked", () => {
    expect(bookingCard(booking({}), text, "es").when).toBe(
      "sábado, 12 de diciembre, 19:00 · 2 personas",
    );
    expect(bookingCard(booking({ time: null, party: 1 }), text, "es").when).toBe(
      "sábado, 12 de diciembre · 1 persona",
    );
    expect(bookingCard(booking({ time: null, party: null }), text, "es").when).toBe(
      "sábado, 12 de diciembre",
    );
  });

  it("names a proposal on another day with its day", () => {
    const card = bookingCard(
      booking({
        status: "proposed",
        proposal: { date: "2026-12-13", time: "18:00" },
        actions: ["accept", "decline", "cancel"],
      }),
      text,
      "es",
    );
    expect(card.status).toBe("Propuesta: domingo, 13 de diciembre, 18:00");
    expect(card.actions[0]!.label).toBe("Aceptar domingo, 13 de diciembre, 18:00");
  });
});

describe("the guest's answers (R1, FR-018, FR-019)", () => {
  it("answers a proposal with «Aceptar {hora}» or «No me sirve», without a confirmation", () => {
    const card = bookingCard(
      booking({
        status: "proposed",
        proposal: { date: "2026-12-12", time: "20:30" },
        actions: ["accept", "decline", "cancel"],
      }),
      text,
      "es",
    );
    expect(card.actions).toEqual([
      { action: "accept", label: "Aceptar 20:30", confirm: false },
      { action: "decline", label: "No me sirve", confirm: false },
    ]);
  });

  it("cancels a pending or confirmed booking after a confirmation, and offers nothing after", () => {
    for (const status of ["pending", "confirmed"] as const) {
      expect(bookingCard(booking({ status, actions: ["cancel"] }), text, "es").actions).toEqual([
        { action: "cancel", label: "Cancelar reserva", confirm: true },
      ]);
    }
    expect(bookingCard(booking({ status: "past" }), text, "es").actions).toEqual([]);
    expect(texts["benefits.booking.cancelAsk"]).toBe(
      "¿Cancelar esta reserva? El comercio la verá cancelada.",
    );
  });

  it("names the API's refusals, and anything else as the generic one", () => {
    expect(answerErrorText("too_late", text)).toBe("Ya pasó la hora de esta reserva.");
    expect(answerErrorText("already_answered", text)).toBe(
      "La reserva cambió. Mira su estado ahora.",
    );
    // Spec 039: the public example guide sends nothing.
    expect(answerErrorText("example_stay", text)).toBe(
      "En la guía de ejemplo no se envían pedidos.",
    );
    expect(answerErrorText("rate_limited", text)).toBe(
      "No pudimos guardar tu respuesta. Inténtalo de nuevo.",
    );
  });

  it("leaves the placeholders for the script", () => {
    expect(texts["benefits.booking.status.proposed"]).toBe("Propuesta: {time}");
    expect(texts["benefits.booking.accept"]).toBe("Aceptar {time}");
    expect(texts["benefits.booking.partyOther"]).toBe("{count} personas");
    expect(bookingListTexts(translator("en"))["benefits.booking.notForMe"]).toBe(
      "Doesn't work for me",
    );
  });
});

describe("where the list sits (R5, FR-016)", () => {
  const assets = {
    script: "/assets/guide.test.js",
    style: "/assets/guide.test.css",
    chatScript: "/assets/chat.test.js",
    chatStyle: "/assets/chat.test.css",
    tvStyle: "/assets/tv.test.css",
    whiteLogo: "/assets/logo-white.test.svg",
    icons: FIXED_ICONS,
    publicDir: "/tmp",
  };
  const benefits: GuestBenefits = {
    code: { state: "none" },
    scope: 10,
    category: null,
    groups: [],
    page: 1,
    hasMore: false,
    nextRadius: 25,
  };
  const g4 = (guide: GuestGuide) =>
    renderToString(
      <BenefitsPage
        t={t}
        locale="es"
        assets={assets}
        guide={guide}
        mapsKey={null}
        benefits={benefits}
      />,
    );
  const withExtras = fixtureGuide(FIXTURE_PUBLIC_ID, "es")!;
  const withoutExtras: GuestGuide = { ...withExtras, extras: { visible: false } };

  it("is empty and hidden in the cached page, so no booking is ever in the HTML", () => {
    const html = renderToString(<MyBookings t={t} />);
    expect(html).toMatch(/<section[^>]*data-my-bookings="true"[^>]*hidden=""/);
    expect(html).toContain('<h2 id="my-bookings-title" class="subtitle">Mis reservas</h2>');
    expect(html).toContain('<ul class="requests"></ul>');
    expect(renderToString(<MyBookings t={translator("en")} />)).toContain("My bookings");
  });

  it("shows «Mis reservas» in Benefits only in a house without extras", () => {
    const without = g4(withoutExtras);
    expect(without).toContain("data-my-bookings");
    expect(without).toContain('"benefits.booking.notForMe":"No me sirve"');
    const withList = g4(withExtras);
    expect(withList).not.toContain("data-my-bookings");
    expect(withList).not.toContain("benefits.booking.notForMe");
  });

  it("tells the booking form where the bookings are listed (FR-009)", () => {
    const business = fixtureBenefitsBusiness(
      FIXTURE_PUBLIC_ID,
      "00000000-0000-4000-8000-0000000000b1",
      "es",
    )!;
    const form = (guide: GuestGuide) =>
      renderToString(
        <BookingPage
          t={t}
          locale="es"
          assets={assets}
          guide={guide}
          mapsKey={null}
          business={{ ...business, booking: business.booking! }}
          error={null}
          until={null}
        />,
      );
    expect(form(withExtras)).toContain("Tus reservas: Extras\u00a0› Mis pedidos y reservas");
    expect(form(withoutExtras)).toContain("Tus reservas: Beneficios\u00a0› Mis reservas");
  });
});
