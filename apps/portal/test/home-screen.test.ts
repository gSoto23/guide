import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { HomeSummary } from "@guidesk/contracts";
import { HomeView } from "../components/home/home-view";
import { expiryParts, stripBars, weekdayAndDay } from "../lib/home";

const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const stay = { guestName: "Sofía", guests: 2, channel: "Airbnb", mayBeBlock: false };

const OWNER: HomeSummary = {
  date: "2026-12-11",
  tiles: {
    arrivingToday: 1,
    nextArrival: "2026-12-24",
    pendingRequests: 2,
    firstExpiry: { at: at(48), timeZone: "America/Costa_Rica", together: true },
    pendingQuestions: 5,
    distinctQuestions: 2,
    generatedThisMonthCrc: 3200,
    purchasesThisMonth: 4,
  },
  movements: [
    {
      ...stay,
      day: "today",
      date: "2026-12-11",
      kind: "arrives",
      stayId: "s1",
      propertyId: "p1",
      propertyName: "Casa Colibrí",
    },
    {
      stayId: "s2",
      guestName: null,
      guests: null,
      channel: "Directo",
      mayBeBlock: true,
      day: "tomorrow",
      date: "2026-12-12",
      kind: "leaves",
      propertyId: "p2",
      propertyName: "Casa Búho",
    },
  ],
  nextDay: { date: "2026-12-24", stays: 3, houses: 3, everyHouse: true, propertyName: null },
  todos: [
    {
      kind: "approve_requests",
      count: 2,
      extraName: "Limpieza extra",
      firstExpiry: { at: at(48), timeZone: "America/Costa_Rica", together: true },
    },
    {
      kind: "answer_question",
      traceId: "t1",
      text: "¿Hay secadora?",
      count: 4,
      houses: 2,
      propertyName: null,
    },
    {
      kind: "answer_question",
      traceId: "t2",
      text: "¿Tienen cuna?",
      count: 1,
      houses: 1,
      propertyName: "Casa Búho",
    },
    {
      kind: "finish_guide",
      propertyId: "p2",
      propertyName: "Casa Búho",
      published: true,
      completeness: 49,
      missing: "arrival",
      moreMissing: true,
    },
    {
      kind: "finish_guide",
      propertyId: "p3",
      propertyName: "Loft",
      published: false,
      completeness: 100,
      missing: null,
      moreMissing: false,
    },
  ],
  rest: { questions: 3, guides: 1, payout: true },
  timeline: {
    rows: [
      {
        propertyId: "p1",
        propertyName: "Casa Colibrí",
        stays: [
          { ...stay, stayId: "s1", checkInDate: "2026-12-11", checkoutDate: "2026-12-14" },
          {
            stayId: "s3",
            guestName: null,
            guests: null,
            channel: "Booking.com",
            mayBeBlock: true,
            checkInDate: "2026-12-14",
            checkoutDate: "2026-12-30",
          },
        ],
      },
      { propertyId: "p2", propertyName: "Casa Búho", stays: [] },
    ],
    moreHouses: 2,
  },
  houses: [
    {
      propertyId: "p1",
      name: "Casa Colibrí",
      cover: { url: "https://media.test/large", smallUrl: "https://media.test/small" },
      published: true,
      completeness: 100,
      today: "2026-12-11",
      occupiedUntil: "2026-12-12",
      nextArrival: "2026-12-24",
      opensThisMonth: 203,
    },
    {
      propertyId: "p2",
      name: "Casa Búho",
      cover: null,
      published: true,
      completeness: 49,
      today: "2026-12-11",
      occupiedUntil: null,
      nextArrival: "2026-12-24",
      opensThisMonth: 1,
    },
    {
      propertyId: "p3",
      name: "Loft",
      cover: null,
      published: false,
      completeness: 100,
      today: "2026-12-11",
      occupiedUntil: null,
      nextArrival: null,
      opensThisMonth: 0,
    },
  ],
  steps: [
    { key: "property", done: true },
    { key: "guide", done: true },
    { key: "calendar", done: true },
    { key: "share", done: false },
    { key: "payout", done: false },
  ],
};

const NEW_ACCOUNT: HomeSummary = {
  ...OWNER,
  tiles: {
    arrivingToday: 0,
    nextArrival: null,
    pendingRequests: 0,
    firstExpiry: null,
    pendingQuestions: 0,
    distinctQuestions: 0,
    generatedThisMonthCrc: 0,
    purchasesThisMonth: 0,
  },
  movements: [],
  nextDay: null,
  todos: [{ kind: "add_payout_details" }],
  rest: { questions: 0, guides: 0, payout: false },
  timeline: { rows: [], moreHouses: 0 },
  houses: [],
  steps: OWNER.steps.map((step) => ({ ...step, done: false })),
};

function render(summary: HomeSummary, canManage = true): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(HomeView, { locale: "es", summary, canManage }),
    }),
  ).replaceAll("\u00a0", " ");
}

/** The text of one card, found by its heading's id. */
const card = (html: string, id: string) =>
  html.split(`aria-labelledby="${id}"`)[1]?.split("</section>")[0] ?? "";

describe("Inicio (spec 032a US1, T014; spec 038 US2)", () => {
  it("gives each tile its line of context", () => {
    const html = render(OWNER);
    expect(html).toContain("Viernes 11 de diciembre");
    expect(html).toContain("Próxima: jue 24 dic");
    // Letters, not \w: «mié» and «sáb» have accents.
    expect(html).toMatch(/stat-tile-due">Vencen el \p{L}+ \d+ \p{L}+, /u);
    expect(html).toContain("2 preguntas distintas");
    expect(html).toMatch(/3[\s.,]?200/);
    expect(html).toContain("4 compras en la red");
  });

  it("shows no line under a tile with nothing to say", () => {
    const quiet = render({
      ...OWNER,
      tiles: { ...NEW_ACCOUNT.tiles, generatedThisMonthCrc: 0, purchasesThisMonth: 0 },
    });
    expect(quiet).not.toContain("stat-tile-period");
  });

  it("lists each task with its detail, all of it one link, and links to what is left out", () => {
    const todos = card(render(OWNER), "home-todos");
    expect(todos).toContain("Aprobar 2 pedidos de Limpieza extra");
    expect(todos).toMatch(/home-due">Vencen el /);
    expect(todos).toContain('href="/es/questions?question=t1"');
    expect(todos).toContain("«¿Hay secadora?»");
    expect(todos).toContain("4 veces en 2 casas");
    expect(todos).toContain("1 vez en Casa Búho");
    expect(todos).toContain("Completar la guía de Casa Búho");
    expect(todos).toContain("Va al 49 %. Falta Bienvenida y check-in, entre otros");
    expect(todos).toContain("Terminar la guía de Loft");
    expect(todos).toContain("Está al 100 %. Falta publicarla");
    expect(todos.match(/class="home-task"/g)).toHaveLength(5);
    expect(todos).toContain('href="/es/questions">Ver 3 preguntas más</a>');
    expect(todos).toContain('href="/es/properties">Ver 1 guía más por terminar</a>');
    expect(todos).toContain('href="/es/earnings">Agregar tus datos de pago</a>');
  });

  it("shows today and tomorrow with the guest's first name, then the next day with arrivals", () => {
    const days = card(render(OWNER), "home-movements");
    expect(days).toContain("Hoy, viernes 11");
    expect(days).toContain("Sofía · 2 huéspedes · Airbnb");
    expect(days).toContain('href="/es/calendar/stays/s1"');
    expect(days).toContain("Mañana, sábado 12");
    expect(days).toContain("Directo · Puede ser un bloqueo");
    expect(days).toContain("Jueves 24");
    expect(days).toContain("Llegan 3 estadías, una en cada casa");
  });

  it("draws the 14 days with links that say what each bar shows, and names the free houses", () => {
    const strip = card(render(OWNER), "home-strip");
    expect(strip).toContain('aria-label="Sofía · 2 huéspedes, 11 dic → 14 dic, Airbnb"');
    expect(strip).toContain(
      'aria-label="Huésped de Booking.com, 14 dic → 30 dic, Puede ser un bloqueo"',
    );
    expect(strip).toContain("home-bar-block");
    expect(strip).toContain("Sin estadías");
    expect(strip).toContain('href="/es/calendar">Ver 2 casas más en Calendario</a>');
    // Inicio arrives drawn by the server (spec 042), where the CSP refuses style attributes: each
    // bar is placed by classes, each day by the stylesheet.
    expect(strip).toMatch(/<li class="strip-from-1 strip-to-\d+"><a class="home-bar/);
    expect(render(OWNER)).not.toMatch(/\sstyle="/);
  });

  it("shows each house with its photo, its guide's state and who is in it", () => {
    const houses = card(render(OWNER), "home-houses");
    expect(houses).toContain('src="https://media.test/small"');
    expect(houses).toContain("property-thumb-empty");
    expect(houses).toContain("Guía completa");
    expect(houses).toContain("Guía al 49 %");
    expect(houses).toContain("Guía sin publicar");
    expect(houses).toContain("<span>Ocupada hasta mañana</span> <span>203 aperturas en dic</span>");
    expect(houses).toContain(
      "<span>Próxima llegada: jue 24 dic</span> <span>1 apertura en dic</span>",
    );
    expect(houses).toContain("<span>Sin reservas próximas</span> <span>0 aperturas en dic</span>");
  });

  it("puts «Primeros pasos» first for a new account, with no empty card under them (FR-019)", () => {
    const html = render(NEW_ACCOUNT);
    expect(html).toContain("Primeros pasos");
    // The one task it has stays; nothing else has content yet.
    expect(html).toContain("Agregar tus datos de pago");
    for (const id of ["home-movements", "home-strip", "home-houses"]) {
      expect(html, id).not.toContain(id);
    }
    expect(html).not.toContain("stat-tile");
    const unpublished = render({
      ...OWNER,
      steps: OWNER.steps.map((step) => (step.key === "guide" ? { ...step, done: false } : step)),
    });
    expect(unpublished.indexOf("Primeros pasos")).toBeLessThan(unpublished.indexOf("Llegan hoy"));
  });

  it("puts the steps last once a guide is published, and hides them once done", () => {
    const html = render(OWNER);
    expect(html.indexOf("Llegan hoy")).toBeLessThan(html.indexOf("Primeros pasos"));
    expect(html).toContain("3 de 5");
    const finished = OWNER.steps.map((step) => ({ ...step, done: true }));
    expect(render({ ...OWNER, steps: finished })).not.toContain("Primeros pasos");
  });

  it("gives an invitado no money, and «Ver» where they can't answer or edit", () => {
    const { generatedThisMonthCrc: _crc, purchasesThisMonth: _n, ...tiles } = OWNER.tiles;
    const html = render(
      {
        ...OWNER,
        tiles,
        rest: { ...OWNER.rest, payout: false },
        steps: OWNER.steps.filter((step) => step.key !== "payout"),
      },
      false,
    );
    expect(html).not.toContain("Este mes");
    expect(html).not.toContain("atos de pago");
    expect(html).toContain("3 de 4");
    expect(html).not.toContain("Responder");
    expect(html).not.toContain(">Completar<");
    expect(html).toContain(">Ver<");
    // An invitado may answer requests (conversations.handle).
    expect(html).toContain(">Revisar<");
  });

  it("says so when nobody arrives and nothing is left to do", () => {
    const html = render({
      ...OWNER,
      movements: [],
      nextDay: null,
      todos: [],
      rest: { questions: 0, guides: 0, payout: false },
      timeline: {
        rows: OWNER.timeline.rows.map((row) => ({ ...row, stays: [] })),
        moreHouses: 0,
      },
    });
    expect(html).toContain("Nadie llega ni sale hoy ni mañana.");
    expect(html).toContain("Todo al día.");
    expect(html).toContain("No hay estadías en los próximos 14 días.");
  });
});

describe("Inicio's days (spec 038 US2)", () => {
  const booking = (stayId: string, checkInDate: string, checkoutDate: string) => ({
    ...stay,
    stayId,
    checkInDate,
    checkoutDate,
  });

  it("draws a bar from the arrival day to the departure day, shared in halves", () => {
    const bars = stripBars(
      [
        booking("before", "2026-12-08", "2026-12-12"),
        booking("after", "2026-12-12", "2026-12-14"),
        booking("long", "2026-12-20", "2026-12-31"),
        booking("gone", "2026-12-01", "2026-12-10"),
      ],
      "2026-12-11",
    );
    expect(bars.map(({ stay: { stayId }, start, end }) => [stayId, start, end])).toEqual([
      ["before", 1, 4],
      ["after", 4, 9],
      ["long", 19, 29],
    ]);
    expect(bars.map(({ cutStart, cutEnd }) => [cutStart, cutEnd])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
  });

  it("gives the bars by arrival, so the strip's grid puts stays that overlap on rows of their own", () => {
    // The grid packs each bar on the first row where it fits, in this order (globals.css).
    const bars = stripBars(
      [booking("b", "2026-12-13", "2026-12-16"), booking("a", "2026-12-11", "2026-12-15")],
      "2026-12-11",
    );
    expect(bars.map(({ stay: { stayId }, start, end }) => [stayId, start, end])).toEqual([
      ["a", 1, 11],
      ["b", 5, 13],
    ]);
  });

  it("says when a request expires in its house's time zone", () => {
    // 05:30 UTC on 17 Dec is still 16 Dec in Costa Rica.
    const expiry = { at: "2026-12-17T05:30:00Z", timeZone: "America/Costa_Rica", together: true };
    const parts = (now: string) => expiryParts("es", expiry, new Date(now)).day;
    expect(parts("2026-12-16T20:00:00Z")).toBe("today");
    expect(parts("2026-12-16T04:00:00Z")).toBe("tomorrow");
    expect(parts("2026-12-14T20:00:00Z")).toBe("other");
    expect(expiryParts("es", expiry).date).toBe("mié 16 dic");
    expect(expiryParts("en", expiry).date).toBe("Wed, Dec 16");
  });

  it("names a day with its month only when the month changes", () => {
    expect(weekdayAndDay("es", "2026-12-24", "2026-12-16")).toBe("jueves 24");
    expect(weekdayAndDay("es", "2027-01-01", "2026-12-30")).toBe("viernes 1 de enero");
    expect(weekdayAndDay("en", "2026-12-24", "2026-12-16")).toBe("Thursday 24");
  });
});
