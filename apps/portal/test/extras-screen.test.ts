import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { MemberServiceRequest } from "@guidesk/contracts";
import { RequestRow } from "../components/extras/extras-screen";
import { ExtrasTabs } from "../components/extras/extras-tabs";
import { RequestsMonthView } from "../components/extras/requests-month-card";
import { timeSince } from "../lib/extras";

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
  stay: { checkInDate: "2026-12-12", checkoutDate: "2026-12-15", guestName: null },
  answeredBy: null,
  answeredAt: null,
  expiresAt: "2026-12-13T15:00:00.000Z",
} as unknown as MemberServiceRequest;

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

describe("Extras › Pedidos (spec 032a US5, T031)", () => {
  it("says how long ago a request arrived", () => {
    expect(timeSince("es", "2026-12-12T17:55:00.000Z", NOW)).toBe("hace 5 minutos");
    expect(timeSince("es", "2026-12-12T15:00:00.000Z", NOW)).toBe("hace 3 horas");
    expect(timeSince("en", "2026-12-10T18:00:00.000Z", NOW)).toBe("2 days ago");
  });

  it("shows a waiting request with its house, price, channel, note and arrival", () => {
    const html = render(createElement(RequestRow, { locale: "es", request: REQUEST, now: NOW }));
    expect(html).toContain("<h3>Paseo en lancha</h3>");
    expect(html).toContain('<span class="badge badge-waiting">');
    expect(html).toContain("Casa Colibrí");
    expect(html).toContain("<dt>Recibido</dt><dd>hace 3 horas</dd>");
    expect(html).toMatch(/<span class="muted">Vence [^<]+<\/span>/);
    expect(html).toContain("Somos cuatro");
    expect(html).toContain("WhatsApp");
  });

  it("marks an approved request as done and a declined one as closed, with its reason", () => {
    const approved = render(
      createElement(RequestRow, {
        locale: "es",
        request: { ...REQUEST, status: "confirmed" },
        now: NOW,
      }),
    );
    expect(approved).toContain('<span class="badge badge-success">');
    expect(approved).not.toContain("Recibido");
    const declined = render(
      createElement(RequestRow, {
        locale: "es",
        request: { ...REQUEST, status: "declined", reasonCode: "unavailable" },
        now: NOW,
      }),
    );
    expect(declined).toMatch(/<span class="badge badge-neutral">[^<]+<\/span>/);
  });

  it("gives the month's counts and approved amounts per currency", () => {
    const html = render(
      createElement(RequestsMonthView, {
        locale: "es",
        summary: {
          month: "2026-12",
          total: 5,
          approved: 3,
          rejected: 1,
          approvedAmounts: [
            { currency: "CRC", amount: 30_000 },
            { currency: "USD", amount: 85 },
          ],
        },
      }),
    );
    expect(html).toContain("Este mes");
    expect(html).toContain("<dd>5</dd>");
    expect(html).toContain("<dd>3</dd>");
    expect(html).toContain("<dd>1</dd>");
    expect(html).toMatch(/30[\s.,]000/);
    expect(html).toContain("85");
  });

  it("marks the current tab", () => {
    const html = render(createElement(ExtrasTabs, { locale: "es", current: "catalog" }));
    expect(html).toContain('aria-current="page" href="/es/extras/catalog"');
    expect(html).toContain(">Pedidos</a>");
  });
});
