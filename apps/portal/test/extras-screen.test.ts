import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { MemberServiceRequest, WorkspaceContact } from "@guidesk/contracts";
import { ExtrasHeader } from "../components/extras/extras-header";
import { RequestRow } from "../components/extras/request-row";
import { RequestsMonthView } from "../components/extras/requests-month";
import { RequestsRoute } from "../components/extras/requests-route";
import { formatStay, formatWeekday } from "../lib/dates";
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

  it("writes near dates with their weekday and no year, and another year's with it", () => {
    expect(formatWeekday("2026-12-15", "es", NOW)).toBe("mar 15 dic");
    expect(formatWeekday("2026-12-15", "en", NOW)).toBe("Tue, Dec 15");
    expect(formatWeekday("2027-01-04", "es", NOW)).toBe("lun 4 ene 2027");
    expect(formatStay("2026-12-13", "2026-12-17", "es", NOW)).toBe("13–17\u00a0dic");
    expect(formatStay("2026-12-28", "2027-01-02", "es", NOW)).toMatch(/2026.+2027/);
  });

  const row = (
    request: Partial<MemberServiceRequest> = {},
    props: { wide?: boolean; showChannel?: boolean; now?: number } = {},
  ) =>
    render(
      createElement(RequestRow, {
        locale: "es",
        request: { ...REQUEST, ...request },
        wide: true,
        showChannel: false,
        now: NOW,
        ...props,
      }),
    );

  it("shows a waiting request with its date, price, house, stay, note and arrival", () => {
    const html = row();
    expect(html).toContain(">Paseo en lancha × 2</h3>");
    expect(html).toMatch(/<span>Para<\/span> <strong>lun 14 dic, 9:00\sa\.\sm\.<\/strong>/);
    // The unit's price says so, and the stay's dates never split.
    expect(html).toContain('<strong class="request-price">USD\u00a030\u00a0c/u</strong>');
    expect(html).toContain(
      'Casa Colibrí · estadía <span class="nowrap">12–15\u00a0dic</span> · recibido hace 3 horas</p>',
    );
    expect(html).toMatch(/<time class="request-due"[^>]*>Vence 13 dic<\/time>/);
    expect(html).toContain("«Somos cuatro»");
    expect(html).not.toContain("badge");
  });

  it("names the guest, and leaves out a quantity of one and the arrival on a phone", () => {
    const guest = { stay: { ...REQUEST.stay, guestName: "Valeria" }, quantity: 1 };
    const desktop = row(guest);
    expect(desktop).toContain(
      'Casa Colibrí · Valeria, estadía <span class="nowrap">12–15\u00a0dic</span> · recibido hace',
    );
    expect(desktop).toContain('<strong class="request-price">USD\u00a030</strong>');
    const phone = row(guest, { wide: false });
    expect(phone).toContain(
      'Casa Colibrí · Valeria, <span class="nowrap">12–15\u00a0dic</span></p>',
    );
    expect(phone).toContain(">Paseo en lancha</h3>");
  });

  it("gives the hour when a request expires today", () => {
    const now = Date.parse("2026-12-13T14:00:00.000Z");
    expect(row({}, { now })).toMatch(/>Vence hoy, \d{1,2}:00\s[ap]\.\sm\.<\/time>/);
  });

  it("says how it arrived only when asked to", () => {
    expect(row()).not.toContain("WhatsApp");
    expect(row({}, { showChannel: true })).toContain("· por WhatsApp</p>");
    expect(row({ channel: "email" }, { showChannel: true })).toContain("· por correo</p>");
  });

  it("marks an approved request as done and a declined one as closed, with who and why", () => {
    const answered = { answeredBy: "Ana", answeredAt: "2026-12-12T16:00:00.000Z" };
    const approved = row({ status: "confirmed", ...answered });
    expect(approved).toContain('<span class="badge badge-success">Aprobado</span>');
    expect(approved).toContain("Aprobado por Ana, 12 dic 2026");
    expect(approved).not.toContain("recibido");
    expect(approved).not.toContain("Vence");
    const declined = row({ status: "declined", reasonCode: "unavailable", ...answered });
    expect(declined).toContain('<span class="badge badge-neutral">Rechazado</span>');
    expect(declined).toContain(">No disponible</p>");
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
    expect(html).toContain("<strong>5</strong> pedidos");
    expect(html).toContain("<strong>3</strong> aprobados");
    expect(html).toContain("<strong>1</strong> rechazado<");
    expect(html).toMatch(/<strong>\D*30[\s.,]000 · .*85<\/strong> aprobado/);
  });

  it("marks the current tab and counts what waits on both, with nothing at 0", () => {
    const header = (current: "requests" | "catalog", waiting: number | null) =>
      render(createElement(ExtrasHeader, { locale: "es", current, waiting, titleId: "title" }));
    const catalog = header("catalog", 3);
    expect(catalog).toContain('aria-current="page" href="/es/extras/catalog">Lo que ofreces</a>');
    for (const html of [catalog, header("requests", 3)]) {
      expect(html).toContain('<span class="tab-count" aria-hidden="true">3</span>');
      expect(html).toContain("3 por aprobar");
    }
    for (const waiting of [0, null]) {
      expect(header("requests", waiting)).toContain(">Pedidos</a>");
    }
  });

  it("says where requests arrive: one channel, both or none", () => {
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
    const whatsapp = route({ whatsappEnabled: true });
    expect(whatsapp).toContain("por <strong>WhatsApp</strong> al +506\u00a08888\u00a07777");
    expect(whatsapp).not.toContain("correo");
    expect(whatsapp).toContain('href="/es/settings/contacts">Cambiar en Ajustes</a>');
    expect(whatsapp).not.toContain("8888 5555");
    expect(route({ emailEnabled: true })).toContain(
      "por <strong>correo</strong> a pedidos@example.com",
    );
    expect(route({ whatsappEnabled: true, emailEnabled: true })).toContain(
      "al +506\u00a08888\u00a07777 y por <strong>correo</strong> a pedidos@example.com",
    );
    expect(route({})).toContain("No tienes WhatsApp ni correo activos");
  });
});
