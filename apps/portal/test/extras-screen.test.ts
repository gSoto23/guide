import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import type { MemberExtra, MemberServiceRequest, WorkspaceContact } from "@guidesk/contracts";
import { blankExtra, ExtraForm, toInput } from "../components/extras/extra-form";
import { ExtrasHeader } from "../components/extras/extras-header";
import { byMonth, HistoryMonth } from "../components/extras/extras-history";
import { ExtraCard } from "../components/extras/house-extras";
import { RequestRow, UpcomingRow } from "../components/extras/request-row";
import { RequestsMonthView } from "../components/extras/requests-month";
import { RequestsRoute } from "../components/extras/requests-route";
import { HomeTodos } from "../components/home/home-todos";
import { WaitingCount } from "../components/shell/extras-count";
import { formatStay } from "../lib/dates";
import {
  askedDay,
  costaRicaMonth,
  extraHref,
  longWeekday,
  monthTitle,
  timeSince,
  weekdaySpan,
  withHouse,
} from "../lib/extras";

const NOW = Date.parse("2026-12-12T18:00:00.000Z");
const REQUEST = {
  id: "r1",
  extraId: "e1",
  name: "Paseo en lancha",
  price: 30,
  currency: "USD",
  quantity: 2,
  status: "waiting",
  requestedDate: "2026-12-14",
  requestedTime: "09:00",
  note: "Somos cuatro",
  channel: "whatsapp",
  reasonCode: null,
  reasonText: null,
  createdAt: "2026-12-12T15:00:00.000Z",
  propertyId: "p1",
  propertyName: "Casa Colibrí",
  timeZone: "America/Costa_Rica",
  stay: { checkInDate: "2026-12-12", checkoutDate: "2026-12-15", guestName: null },
  answeredBy: null,
  answeredAt: null,
  expiresAt: "2026-12-14T15:00:00.000Z",
  image: null,
} as unknown as MemberServiceRequest;

const EXTRA: MemberExtra = {
  ...blankExtra("es"),
  id: "e1",
  propertyId: "p1",
  position: 0,
  version: 1,
  updatedAt: "2026-12-01T00:00:00.000Z",
  name: { es: "Traslado al aeropuerto", en: "Airport transfer" },
  description: { es: "Te llevamos al aeropuerto." },
  price: 85,
  needsTime: true,
  maxPerStay: 2,
  media: null,
};

function render(element: ReactNode, locale: "es" | "en" = "es"): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "es" ? es : en,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

describe("Extras dates and addresses (spec 039)", () => {
  it("keeps the older helpers", () => {
    expect(timeSince("es", "2026-12-12T17:55:00.000Z", NOW)).toBe("hace 5 minutos");
    expect(formatStay("2026-12-13", "2026-12-17", "es", NOW)).toBe("13–17\u00a0dic");
  });

  it("lets a stay across the new year wrap after its dash, never inside an end", () => {
    expect(formatStay("2026-12-29", "2027-01-01", "en", NOW)).toBe(
      "Dec\u00a029,\u00a02026\u00a0– Jan\u00a01,\u00a02027",
    );
    expect(formatStay("2026-12-29", "2027-01-01", "es", NOW)).toBe(
      "29\u00a0dic\u00a02026\u00a0– 1\u00a0ene\u00a02027",
    );
    expect(formatStay("2026-12-28", "2026-12-31", "en", NOW)).toBe("Dec\u00a028\u00a0– 31");
  });

  it("writes the requested day in full, with the year only when it is another one", () => {
    expect(longWeekday("2026-12-24", "es", NOW)).toBe("Jueves 24 dic");
    expect(longWeekday("2026-12-24", "en", NOW)).toBe("Thursday, Dec 24");
    expect(longWeekday("2027-01-04", "es", NOW)).toBe("Lunes 4 ene 2027");
  });

  it("counts a request in the Costa Rica month and day it was made", () => {
    // 1 January 03:00 UTC is still 31 December in Costa Rica.
    expect(costaRicaMonth("2027-01-01T03:00:00.000Z")).toBe("2026-12");
    expect(costaRicaMonth("2027-01-01T07:00:00.000Z")).toBe("2027-01");
    expect(askedDay("2026-12-20T15:00:00.000Z", "es", NOW)).toBe("20 dic");
    expect(askedDay("2026-12-20T15:00:00.000Z", "en", NOW)).toBe("Dec 20");
    expect(askedDay("2025-11-08T15:00:00.000Z", "es", NOW)).toMatch(/^8 nov.*2025$/);
  });

  it("names a month, with its year when it is not this one", () => {
    expect(monthTitle("2026-12", "es", NOW)).toBe("Diciembre");
    expect(monthTitle("2026-11", "en", NOW)).toBe("November");
    expect(monthTitle("2025-11", "es", NOW)).toBe("Noviembre 2025");
  });

  it("joins three or more days in a row, and lists the rest", () => {
    expect(weekdaySpan([1, 2, 3, 4, 5, 6])).toEqual({ from: 1, to: 6 });
    expect(weekdaySpan([6, 5, 4])).toEqual({ from: 4, to: 6 });
    expect(weekdaySpan([1, 2])).toBeNull();
    expect(weekdaySpan([1, 3, 5])).toBeNull();
    expect(weekdaySpan([1, 2, 3, 4, 5, 6, 7])).toBeNull();
  });

  it("keeps the chosen house in the tabs and in the extra's page", () => {
    expect(withHouse("/es/extras", "")).toBe("/es/extras");
    expect(withHouse("/es/extras", "p 1")).toBe("/es/extras?propertyId=p%201");
    expect(extraHref("es", {})).toBe("/es/extras/catalog/new");
    expect(extraHref("es", { propertyId: "p1", suggestion: "airport_pickup", from: "house" })).toBe(
      "/es/extras/catalog/new?propertyId=p1&suggestion=airport_pickup&from=house",
    );
    expect(extraHref("en", { propertyId: "p1", extraId: "e1", from: "property" })).toBe(
      "/en/extras/catalog/edit?propertyId=p1&extraId=e1&from=property",
    );
  });
});

describe("Extras › Pedidos (spec 039, drawings 17 and 21)", () => {
  const row = (request: Partial<MemberServiceRequest> = {}, now = NOW) =>
    render(createElement(RequestRow, { locale: "es", request: { ...REQUEST, ...request }, now }));

  it("shows a request to approve with its day, house, stay, note, price and expiry", () => {
    const html = row();
    expect(html).toContain(">Paseo en lancha × 2</h3>");
    expect(html).toMatch(/<p class="request-when">Lunes 14 dic, 09:00<\/p>/);
    expect(html).toContain(
      'Casa Colibrí · </span>estadía <span class="nowrap">12–15\u00a0dic</span></p>',
    );
    expect(html).toContain("«Somos cuatro»");
    expect(html).toContain('<strong class="request-price">USD\u00a030\u00a0c/u</strong>');
    expect(html).toMatch(
      /<time class="badge badge-waiting"[^>]*>Vence el lun 14 dic, 09:00<\/time>/,
    );
    // Without a photo of its own, a tile with a gift.
    expect(html).toMatch(/<span class="request-photo"><svg/);
    expect(html).not.toContain("recibido");
  });

  it("names the guest, its photo, and a request without a day", () => {
    const html = row({
      quantity: 1,
      requestedDate: null,
      requestedTime: null,
      stay: { ...REQUEST.stay, guestName: "Valeria" },
      image: { url: "https://cdn.test/large.webp", smallUrl: "https://cdn.test/small.webp" },
    });
    expect(html).toContain(">Paseo en lancha</h3>");
    expect(html).toContain('<p class="request-when">Sin fecha</p>');
    expect(html).toContain("Casa Colibrí · </span><span>Valeria · </span>estadía");
    expect(html).toContain('<img class="request-photo" src="https://cdn.test/small.webp" alt=""');
    expect(html).toContain('<strong class="request-price">USD\u00a030</strong>');
  });

  it("says when it expires as Inicio does: today, tomorrow or the day, with the hour", () => {
    const today = Date.parse("2026-12-14T14:00:00.000Z");
    expect(row({}, today)).toMatch(/>Vence hoy, 09:00<\/time>/);
    const dayBefore = Date.parse("2026-12-13T14:00:00.000Z");
    expect(row({}, dayBefore)).toMatch(/>Vence mañana, 09:00<\/time>/);
    // The same words as Inicio's «Por aprobar» for one request (spec 039 review).
    const home = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        timeZone: "America/Costa_Rica",
        children: createElement(HomeTodos, {
          locale: "es",
          canManage: true,
          summary: {
            todos: [
              {
                kind: "approve_requests",
                count: 1,
                extraName: "Paseo en lancha",
                firstExpiry: { at: REQUEST.expiresAt, timeZone: REQUEST.timeZone, together: true },
              },
            ],
            rest: { questions: 0, guides: 0, payout: false },
          },
        }),
      }),
    );
    const due = (html: string) => />(Vence [^<]+)</.exec(html)?.[1];
    expect(due(home)).toBe(due(row({}, Date.now())));
  });

  it("dates the expiry in the house's time zone, whatever the reader's", () => {
    // 03:58 UTC on 24 Dec is still 23 Dec, 21:58 in Costa Rica: Inicio's day, not the reader's.
    const late = { expiresAt: "2026-12-24T03:58:00.000Z" };
    const monday = Date.parse("2026-12-21T22:00:00.000Z");
    expect(row(late, monday)).toMatch(/>Vence el mié 23 dic, 21:58<\/time>/);
    expect(row({ ...late, timeZone: "Europe/Madrid" }, monday)).toMatch(
      />Vence el jue 24 dic, 04:58<\/time>/,
    );
    // The evening before, in the house's day, it is tomorrow.
    const tuesday = Date.parse("2026-12-23T03:00:00.000Z");
    expect(row(late, tuesday)).toMatch(/>Vence mañana, 21:58<\/time>/);
  });

  it("puts an approved request still to do on its day, with time, house and guest", () => {
    const upcoming = (request: Partial<MemberServiceRequest>) =>
      render(
        createElement(UpcomingRow, {
          locale: "es",
          request: { ...REQUEST, status: "confirmed", ...request },
          now: NOW,
        }),
      );
    const html = upcoming({ stay: { ...REQUEST.stay, guestName: "Elena" } });
    expect(html).toContain('data-request="r1"');
    expect(html).toContain('<time class="upcoming-day" dateTime="2026-12-14">');
    expect(html).toContain(
      '<span aria-hidden="true">LUN</span><strong aria-hidden="true">14</strong>',
    );
    expect(html).toContain('<span class="visually-hidden">Lunes 14 dic</span>');
    expect(html).toMatch(/<p class="request-line">09:00 · Casa Colibrí · Elena<\/p>/);
    // Without a day of its own: the stay's arrival, and the stay under the name.
    const noDay = upcoming({ requestedDate: null, requestedTime: null });
    expect(noDay).toContain('dateTime="2026-12-12"');
    expect(noDay).toContain('estadía <span class="nowrap">12–15\u00a0dic</span>');
    // FR-111: a day in another month than the house's own says which, «VIE 1 ENE».
    expect(html).not.toContain("DIC</span>");
    const january = upcoming({ requestedDate: "2027-01-01" });
    expect(january).toContain(
      '<span aria-hidden="true">VIE</span><strong aria-hidden="true">1</strong><span aria-hidden="true">ENE</span>',
    );
  });

  it("gives the month's approved amounts per currency and its counts", () => {
    const month = (approvedAmounts: { currency: string; amount: number }[]) =>
      render(
        createElement(RequestsMonthView, {
          locale: "es",
          month: "2026-12",
          summary: { month: "2026-12", total: 8, approved: 6, rejected: 1, approvedAmounts },
        }),
      );
    const html = month([
      { currency: "CRC", amount: 30_000 },
      { currency: "USD", amount: 310 },
    ]);
    expect(html).toContain(">Diciembre</h2>");
    expect(html).toContain('<p class="requests-month-label">Aprobado</p>');
    expect(html).toMatch(/<p class="requests-month-amount">\D*30[\s.,]000 · USD\s310<\/p>/);
    expect(html).toContain("<dt>Pedidos aprobados</dt><dd>6</dd>");
    expect(html).toContain("<dt>Rechazados</dt><dd>1</dd>");
    expect(month([])).toContain('<span class="muted">Nada aprobado todavía</span>');
  });

  it("marks the current tab, counts what waits, and offers «Nuevo extra» to editors", () => {
    const header = (
      current: "requests" | "catalog" | "history",
      waiting: number | null,
      props: { propertyId?: string; canAdd?: boolean } = {},
    ) =>
      render(
        createElement(ExtrasHeader, {
          locale: "es",
          current,
          waiting,
          titleId: "title",
          propertyId: props.propertyId ?? "",
          canAdd: props.canAdd ?? true,
        }),
      );
    const history = header("history", 3);
    expect(history).toContain('aria-current="page" href="/es/extras/history">Historial</a>');
    expect(history).toContain('<span class="tab-count" aria-hidden="true">3</span>');
    expect(history).toContain("3 por aprobar");
    expect(history).toContain('href="/es/extras/catalog/new"');
    expect(history).toContain('<span class="extras-new-long">Nuevo extra</span>');
    expect(history).toContain('<span class="extras-new-short">Nuevo</span>');
    expect(header("requests", 0)).toContain(">Pedidos</a>");
    // A chosen house stays in every tab and goes to the new extra.
    const house = header("catalog", null, { propertyId: "p1" });
    expect(house).toContain('href="/es/extras?propertyId=p1">Pedidos</a>');
    expect(house).toContain('href="/es/extras/catalog/new?propertyId=p1&amp;from=house"');
    // An «invitado» doesn't change the catalog.
    expect(header("requests", 2, { canAdd: false })).not.toContain("Nuevo extra");
  });

  it("counts the requests to approve next to «Extras» in the menu, as the tab says it", () => {
    expect(render(createElement(WaitingCount, { count: 2 }))).toBe(
      '<span class="nav-count"><span aria-hidden="true">2</span>' +
        '<span class="visually-hidden">2 por aprobar</span></span>',
    );
    expect(render(createElement(WaitingCount, { count: 1 }), "en")).toContain(
      '<span class="visually-hidden">1 to approve</span>',
    );
    expect(render(createElement(WaitingCount, { count: 0 }))).toBe("");
  });

  it("says where requests arrive, with «Cambiar» going to Ajustes", () => {
    const route = (contact: Partial<WorkspaceContact>) =>
      render(
        createElement(RequestsRoute, {
          locale: "es",
          contact: {
            whatsappNumber: "50688887777",
            whatsappEnabled: false,
            email: "pedidos@example.com",
            emailEnabled: false,
            urgentPhone: "50688885555",
            version: 1,
            ...contact,
          },
        }),
      );
    const both = route({ whatsappEnabled: true, emailEnabled: true });
    expect(both).toContain("Los pedidos te llegan por WhatsApp y por correo. ");
    expect(both).toContain('href="/es/settings/contacts">Cambiar</a>');
    expect(route({ whatsappEnabled: true })).toContain("Los pedidos te llegan por WhatsApp.");
    expect(route({ emailEnabled: true })).toContain("Los pedidos te llegan por correo.");
    expect(route({})).toContain("No tienes WhatsApp ni correo activos");
  });
});

describe("Extras › Historial (spec 039, drawings 19 and 21)", () => {
  const ITEMS = [
    {
      ...REQUEST,
      id: "a",
      status: "confirmed",
      quantity: 1,
      createdAt: "2026-12-20T15:00:00.000Z",
      stay: { ...REQUEST.stay, guestName: "Elena" },
    },
    {
      ...REQUEST,
      id: "b",
      status: "declined",
      quantity: 1,
      reasonCode: "unavailable",
      reasonText: "Ya no hay lancha",
      createdAt: "2026-12-12T15:00:00.000Z",
    },
    { ...REQUEST, id: "c", status: "expired", createdAt: "2026-11-08T15:00:00.000Z" },
  ] as MemberServiceRequest[];
  const SUMMARY = {
    month: "2026-12",
    total: 2,
    approved: 1,
    rejected: 1,
    approvedAmounts: [{ currency: "USD", amount: 30 }],
  };

  it("cuts the list where the month it was asked in changes", () => {
    expect(byMonth(ITEMS).map(([month, items]) => [month, items.map((item) => item.id)])).toEqual([
      ["2026-12", ["a", "b"]],
      ["2026-11", ["c"]],
    ]);
  });

  const month = (wide: boolean, first = true) =>
    render(
      createElement(HistoryMonth, {
        locale: "es",
        month: "2026-12",
        items: ITEMS.slice(0, 2),
        summary: SUMMARY,
        wide,
        first,
        now: NOW,
      }),
    );

  it("shows a month as a table from 1024 px, with what was approved in it", () => {
    const html = month(true);
    expect(html).toContain(">Diciembre</h2><p>USD\u00a030 aprobado</p>");
    expect(html).toContain('<table class="data-table history-table">');
    for (const column of ["Pedido el", "Extra", "Casa y huésped", "Respuesta"]) {
      expect(html).toContain(`<th scope="col">${column}</th>`);
    }
    expect(html).toContain(
      '<td class="muted">20 dic</td><th scope="row">Paseo en lancha</th><td class="muted">Casa Colibrí · Elena</td>',
    );
    expect(html).toContain('<span class="badge badge-success">Aprobado</span>');
    expect(html).toContain('<td class="num">USD\u00a030</td>');
    // What wasn't approved shows why, and its price struck through.
    expect(html).toContain(
      '<span class="badge badge-neutral">Rechazado</span><span class="history-reason">No disponible: Ya no hay lancha</span>',
    );
    expect(html).toContain('<td class="num"><s>USD\u00a030</s></td>');
    expect(month(true, false)).toContain('class="data-table history-table later"');
  });

  it("shows a month as a list on a phone, naming only the answers that weren't approvals", () => {
    const html = month(false);
    expect(html).toContain('<ul class="list-plain extras-history-list">');
    expect(html).toContain('<p class="request-line">20 dic · Casa Colibrí · Elena</p>');
    expect(html.match(/history-answer/g)).toHaveLength(1);
    expect(html).toContain('<strong class="request-price"><s>USD\u00a030</s></strong>');
  });

  it("says an expired request went unanswered, in amber", () => {
    const html = render(
      createElement(HistoryMonth, {
        locale: "es",
        month: "2026-11",
        items: ITEMS.slice(2),
        summary: null,
        wide: true,
        first: true,
        now: NOW,
      }),
    );
    expect(html).toContain('<span class="badge badge-waiting">Venció sin respuesta</span>');
    expect(html).toContain(">Noviembre</h2></div>");
  });
});

describe("Extras › Lo que ofreces (spec 039, drawings 18 and 21)", () => {
  const card = (
    extra: Partial<MemberExtra> = {},
    props: { canEdit?: boolean; wide?: boolean } = {},
  ) =>
    render(
      createElement(ExtraCard, {
        locale: "es",
        extra: { ...EXTRA, ...extra },
        canEdit: props.canEdit ?? true,
        wide: props.wide ?? true,
        editHref: "/es/extras/catalog/edit?propertyId=p1&extraId=e1",
        busy: false,
        onToggle: () => undefined,
        menu: createElement("span", { className: "menu" }),
      }),
    );

  it("shows the extra's name, price, what the guest picks and its rules", () => {
    const html = card();
    expect(html).toContain("<h3>Traslado al aeropuerto</h3>");
    expect(html).toContain('<strong class="extra-price">USD\u00a085</strong>');
    expect(html).toContain(
      '<p class="extra-rules">Elige fecha y hora<br/>24 h antes · hasta 2 por estadía</p>',
    );
    const days = card({ needsTime: false, maxPerStay: 1, weekdays: [1, 2, 3, 4, 5, 6] });
    expect(days).toContain("Elige fecha<br/>24 h antes · lunes a sábado</p>");
    const own = card({ leadTimeHours: 48, preApproved: true, weekdays: [1, 3, 5] });
    expect(own).toContain("48 h antes · lun, mié, vie · hasta 2 por estadía · se aprueba sola");
    const late = card({ turnover: "late_checkout", needsDate: false, needsTime: false });
    expect(late).toContain("El día de salida<br/>Si la casa está libre</p>");
    expect(card({ price: 0 })).toContain('<strong class="extra-price">Gratis</strong>');
  });

  it("names its switch and «Editar» after the extra, starting with the words shown", () => {
    const html = card({ visible: false });
    expect(html).toContain('class="extra-card is-hidden"');
    expect(html).toContain('<span class="badge badge-neutral extra-hidden-tag">Oculto</span>');
    expect(card({ visible: true })).not.toContain("extra-hidden-tag");
    expect(html).toMatch(/<input type="checkbox" role="switch" class="switch"/);
    expect(html).toContain(
      'Visible<span class="visually-hidden"> “Traslado al aeropuerto”</span></span></label>',
    );
    expect(html).toContain(
      'href="/es/extras/catalog/edit?propertyId=p1&amp;extraId=e1">Editar<span class="visually-hidden"> “Traslado al aeropuerto”</span></a>',
    );
    // Without a photo, «Agregar foto» opens its page.
    expect(html).toContain(
      'Agregar foto<span class="visually-hidden"> a “Traslado al aeropuerto”</span>',
    );
    expect(html).toContain('<span class="menu"></span>');
  });

  it("opens the extra from its name on a phone, and shows its photo", () => {
    const html = card(
      { media: { url: "https://cdn.test/large.webp", smallUrl: "https://cdn.test/small.webp" } },
      { wide: false },
    );
    expect(html).toContain(
      '<a class="extra-open" href="/es/extras/catalog/edit?propertyId=p1&amp;extraId=e1">Traslado al aeropuerto</a>',
    );
    expect(html).toContain('src="https://cdn.test/small.webp"');
    expect(html).not.toContain(">Editar<");
  });

  it("shows an «invitado» whether it is visible, with nothing to change", () => {
    const html = card({}, { canEdit: false });
    expect(html).toContain('<span class="badge badge-success">Visible</span>');
    expect(card({ visible: false }, { canEdit: false })).toContain(
      '<span class="badge badge-neutral">Oculto</span>',
    );
    for (const part of ['role="switch"', "Editar", "Agregar foto", 'class="menu"']) {
      expect(html).not.toContain(part);
    }
  });
});

describe("An extra's page (spec 039, drawings 20 and 22)", () => {
  const fields = (overrides: Record<string, unknown> = {}) => ({
    sourceLanguage: "es" as const,
    name: { es: "Traslado", en: "" },
    description: { es: "", en: "" },
    price: "85",
    currency: "USD" as const,
    leadTimeHours: 24,
    weekdays: [3, 1, 2],
    pick: "dateTime" as const,
    turnover: "late_checkout" as const,
    turnoverTime: false,
    dateRange: "before_arrival" as const,
    maxPerStay: 2,
    preApproved: false,
    visible: true,
    ...overrides,
  });

  it("turns each pick into the dates and time the guest gives", () => {
    const input = (overrides: Record<string, unknown>) => {
      const result = toInput(fields(overrides));
      if ("errors" in result) throw new Error(result.errors.join());
      return result.input;
    };
    expect(input({})).toMatchObject({
      name: { es: "Traslado" },
      price: 85,
      weekdays: [1, 2, 3],
      needsDate: true,
      needsTime: true,
      turnover: null,
      dateRange: "before_arrival",
      maxPerStay: 2,
    });
    expect(input({ pick: "date" })).toMatchObject({ needsDate: true, needsTime: false });
    expect(input({ pick: "none" })).toMatchObject({ needsDate: false, needsTime: false });
    // Early check-in and late checkout use the stay's days, once per stay, maybe with a time.
    expect(input({ pick: "turnover", turnoverTime: true })).toMatchObject({
      turnover: "late_checkout",
      needsDate: false,
      needsTime: true,
      dateRange: "stay",
      maxPerStay: 1,
    });
  });

  it("asks for a name, a price and at least one day", () => {
    expect(toInput(fields({ name: { es: " ", en: "Transfer" } }))).toEqual({ errors: ["name"] });
    expect(toInput(fields({ price: "1,555" }))).toEqual({ errors: ["price"] });
    expect(toInput(fields({ price: "" }))).toEqual({ errors: ["price"] });
    expect(toInput(fields({ weekdays: [] }))).toEqual({ errors: ["weekdays"] });
    const comma = toInput(fields({ price: "12,5" }));
    expect("input" in comma && comma.input.price).toBe(12.5);
  });

  const page = (wide: boolean) =>
    render(
      createElement(ExtraForm, {
        locale: "es",
        title: "Traslado al aeropuerto",
        initial: { ...EXTRA, mediaId: null },
        media: null,
        house: { id: "p1", name: "Casa Colibrí" },
        houses: null,
        back: { href: "/es/extras/catalog", label: "Lo que ofreces" },
        busy: false,
        error: null,
        wide,
        onSave: () => undefined,
      }),
    );

  it("lays out what is offered, what the guest picks, the rules and the guest's view", () => {
    const html = page(true);
    expect(html).toContain('<a class="back-link" href="/es/extras/catalog">Lo que ofreces</a>');
    expect(html).toMatch(
      /<h1 id="[^"]+">Traslado al aeropuerto<\/h1><p class="muted">Casa Colibrí<\/p>/,
    );
    for (const title of ["Qué ofreces", "Qué elige el huésped", "Reglas", "Así lo ve el huésped"]) {
      expect(html).toContain(`>${title}</h2>`);
    }
    expect(html).toContain(">Nombre</label>");
    expect(html).toContain("<strong>En inglés</strong>");
    expect(html).toContain("Airport transfer");
    expect(html).toContain('Editar<span class="visually-hidden"> En inglés</span>');
    expect(html).toMatch(
      /<input type="radio" name="[^"]+" checked=""\/><span><strong>Fecha y hora<\/strong>/,
    );
    expect(html).toContain('<option value="24" selected="">24 horas antes</option>');
    expect(html).toContain(
      '<span class="extra-day">L</span><span class="visually-hidden">, lunes</span>',
    );
    expect(html).toContain(">Aprobar sin preguntarme</label>");
    expect(html).toContain(">Visible en la guía</label>");
    expect(html).toContain('<span class="extra-preview-ask" aria-hidden="true">Pedir</span>');
    // «Guardar» is the page's one filled button, beside «Cancelar» from 1024 px.
    expect(html.match(/button-primary/g)).toHaveLength(1);
    expect(html).toContain(
      '<a class="button button-secondary" href="/es/extras/catalog">Cancelar</a>',
    );
    expect(html).not.toContain("save-bar");
  });

  it("keeps «Guardar» at the foot of a phone's screen", () => {
    const html = page(false);
    expect(html).toContain(
      '<div class="save-bar"><button type="submit" class="button button-primary"',
    );
    expect(html).not.toContain(">Cancelar</a>");
  });
});
