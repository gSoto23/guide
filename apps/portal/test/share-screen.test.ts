import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { ShareStay } from "@guidesk/contracts";
import es from "@guidesk/i18n/messages/es.json";
import { ConfirmProvider } from "../components/confirm-dialog";
import { HouseLink } from "../components/share/house-link";
import { MessageTemplate } from "../components/share/message-template";
import { StaysCard } from "../components/share/stays-card";
import { scheduledMessageTemplate } from "@guidesk/domain";

/**
 * Spec 038 US3 (FR-022 to FR-026): Compartir's three cards. Which cards a role gets is the API's
 * answer (share-property.test.ts) and the browser test's. Fictional data.
 */
const URL = "https://guia.test/g/abcdefghijklmnopqrstuvwxyz";

function render(element: ReactElement): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(ConfirmProvider, null, element),
    }),
  ).replaceAll("\u00a0", " ");
}

const house = (onRegenerate?: () => Promise<void>) =>
  render(
    createElement(HouseLink, {
      locale: "es",
      propertyId: "p1",
      propertyName: "Casa Colibrí",
      link: { url: URL, createdAt: "2026-12-01T10:00:00.000Z" },
      opens: 371,
      qrBase: "/api/v1/workspaces/w1/properties/p1/share",
      onRegenerate,
    }),
  );

const LINK: ShareStay["link"] = {
  status: "active",
  devices: 0,
  firstOpenedAt: null,
  valuesShown: 0,
  lockedUntil: null,
  lastCopiedAt: "2026-12-10T10:00:00.000Z",
};

const stay = (stayId: string, change: Partial<ShareStay>, link: Partial<ShareStay["link"]> = {}) =>
  ({
    stayId,
    checkInDate: "2026-12-13",
    checkoutDate: "2026-12-17",
    guestName: "Lucas",
    channel: "Directo",
    mayBeBlock: false,
    opensWithReservation: false,
    ...change,
    link: { ...LINK, ...link },
  }) satisfies ShareStay;

const stays = (list: ShareStay[], requireConfirmationCode = false) =>
  render(
    createElement(StaysCard, {
      locale: "es",
      propertyId: "p1",
      stays: list,
      requireConfirmationCode,
      onConfirmationChange: async () => undefined,
      onChange: async () => undefined,
    }),
  );

describe("«Enlace de la casa»", () => {
  it("shows the house's own QR, the link, its opens and both downloads", () => {
    const html = house();
    expect(html).toContain(
      'src="/api/v1/workspaces/w1/properties/p1/share/qr.svg?v=2026-12-01T10%3A00%3A00.000Z"',
    );
    expect(html).toContain('alt="Código QR de la guía de Casa Colibrí"');
    expect(html).toContain(`<code>${URL}</code>`);
    expect(html).toContain("371 aperturas en 30 días");
    expect(html).toMatch(/aria-haspopup="menu"[^>]*>Descargar QR</);
    expect(html).toMatch(/href="[^"]*\/qr\.png" download=""/);
    expect(html).toMatch(/href="[^"]*\/qr\.svg" download=""/);
    expect(html).toContain('href="/es/properties/p1/share/poster"');
  });

  it("offers a new link only to those who can make one", () => {
    expect(house()).not.toContain("Crear un enlace nuevo");
    expect(house(async () => undefined)).toContain("Crear un enlace nuevo");
  });
});

describe("«Reservas»", () => {
  it("says who stays, from where, and whether the guest opened the link", () => {
    const html = stays([
      stay("s1", {}, { devices: 1, firstOpenedAt: "2026-12-14T18:00:00.000Z" }),
      stay("s2", { guestName: null, channel: "Airbnb", mayBeBlock: true }),
      stay("s3", {}, { status: "not_created", lastCopiedAt: null }),
      stay("s4", {}, { status: "device_limit", devices: 5, valuesShown: 2 }),
    ]);
    const rows = html.split('class="stay-row"').slice(1);
    expect(rows[0]).toContain("<strong>13–17 dic</strong>");
    expect(rows[0]).toContain("Lucas · Directo");
    expect(rows[0]).toContain("badge-success");
    expect(rows[0]).toContain("Abierto el 14 dic · 1 dispositivo · códigos sin ver");
    expect(rows[1]).toContain(">Airbnb · Puede ser un bloqueo<");
    expect(rows[1]).toContain("Sin abrir");
    expect(rows[1]).not.toContain("stay-row-detail");
    expect(rows[2]).toContain("enlace sin copiar");
    expect(rows[3]).toContain("Límite de dispositivos");
    expect(rows[3]).toContain(">5 dispositivos · códigos vistos 2 veces<");
  });

  it("names each button with its stay, and keeps the link itself for after the identity step", () => {
    const html = stays([stay("s1", {})]);
    expect(html).toContain('aria-label="Copiar enlace de estadía, 13–17 dic"');
    expect(html).toContain('aria-label="Mensaje de estadía, 13–17 dic"');
    expect(html).toContain('aria-label="Más acciones del enlace 13–17 dic"');
    expect(html).toContain("Revocar");
    expect(html).not.toContain("share-url");
  });

  it("offers no link or message for a stay whose link ended, and no menu before the first copy", () => {
    const ended = stays([stay("s1", {}, { status: "ended" })]);
    expect(ended).toContain("Terminado");
    expect(ended).not.toContain("Copiar enlace");
    expect(ended).not.toContain(">Mensaje<");
    const fresh = stays([stay("s1", {}, { status: "not_created" })]);
    expect(fresh).not.toContain("Más acciones");
  });

  it("shows an Airbnb booking the automated message opens as ready, its actions in the menu", () => {
    const html = stays([
      stay("s1", { channel: "Airbnb", opensWithReservation: true }, { status: "not_created" }),
      stay(
        "s2",
        { channel: "Airbnb", opensWithReservation: true },
        { devices: 2, firstOpenedAt: "2026-12-14T18:00:00.000Z" },
      ),
    ]);
    const rows = html.split('class="stay-row"').slice(1);
    expect(rows[0]).toContain("Lista");
    expect(rows[0]).toContain("Abre con el código de reserva");
    expect(rows[0]).not.toContain('aria-label="Copiar enlace de estadía');
    expect(rows[0]).toContain('aria-label="Más acciones del enlace 13–17 dic"');
    // Once a guest opens it, the host sees where, as for any stay link (audit, D2).
    expect(rows[1]).toContain("Abierto el 14 dic · 2 dispositivos · códigos sin ver");
  });

  it("keeps the lock notice", () => {
    expect(stays([stay("s1", {}, { lockedUntil: "2026-12-13T20:00:00.000Z" })])).toContain(
      "Verificación en pausa hasta las",
    );
  });

  it("ends with the confirmation code's switch, also with no stays", () => {
    const html = stays([], true);
    expect(html).toContain("No hay estadías próximas.");
    expect(html).toMatch(
      /role="switch"[^>]*aria-label="Pedir un código de confirmación"[^>]*checked/,
    );
    expect(html).toContain("El huésped escribe 6 caracteres");
    const rows = stays([stay("s1", {})]);
    expect(rows.indexOf('role="switch"')).toBeGreaterThan(rows.indexOf('class="stay-row"'));
  });
});

describe("«Mensaje automático» (spec 040 FR-H11)", () => {
  const template = scheduledMessageTemplate("es", {
    propertyName: "Casa Colibrí",
    propertyLink: URL,
  });
  const html = render(
    createElement(MessageTemplate, {
      locale: "es",
      templates: { es: template, en: "Hi!" },
      link: URL,
      bookings: true,
    }),
  );

  it("shows the house link ending in Airbnb's code detail, marked to be swapped", () => {
    expect(html).toContain(
      `<span class="share-bubble-link">${URL}?r=</span><span class="share-field">Código de confirmación</span>`,
    );
    expect(html).not.toMatch(/escribe/i);
  });

  it("gives Airbnb's four steps first, with the other platforms beside it", () => {
    expect(html).toMatch(/aria-pressed="true">Airbnb</);
    for (const name of ["Booking.com", "Vrbo"]) {
      expect(html).toContain(`aria-pressed="false">${name}<`);
    }
    expect(html.match(/<ol class="share-steps">.*?<\/ol>/)?.[0].match(/<li>/g)).toHaveLength(4);
    expect(html).toContain("Borra «Código de confirmación» al final del enlace");
    expect(html).toContain("Pruébalo con una reserva.");
  });
});
