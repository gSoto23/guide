import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CodeState, GuestGuide } from "@guidesk/contracts";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import {
  ArrivalParts,
  arrivalSummaries,
  BenefitsCodeCard,
  createGuestTranslator,
  GuestHome,
  hasArrival,
} from "../src/index.js";

/**
 * Spec 036b US6 (T006, T007): the home's «Llegada» block, its summaries and sheets, and the code
 * card shared with «Beneficios». Fictional data; no summary ever carries a code or a password.
 */
const t = createGuestTranslator("es", guestEs);
const LOCKBOX = "00000000-0000-4000-8000-0000000000f1";
const WIFI_FIELD = "00000000-0000-4000-8000-0000000000f3";

const guide = {
  publicId: "abc123",
  language: "es",
  languages: ["es", "en"],
  primaryLanguage: "es",
  propertyName: "Casa Prueba",
  zone: "Santa Teresa",
  timeZone: "America/Costa_Rica",
  country: "CR",
  emergencyNumber: "911",
  facts: { checkInTime: "15:00", checkoutTime: "10:00", maxGuests: 4, address: null },
  publishedAt: null,
  sections: [],
  lockedFields: [{ id: LOCKBOX, kind: "lockbox_code", label: "Caja de llaves", set: true }],
  wifi: { network: "CasaDemoCompleta", fieldId: null, password: "ClaveDePrueba" },
  checkIn: { rows: [{ method: "keybox", fieldId: LOCKBOX }], note: null, stepsSectionId: null },
  benefits: null,
  address: { printed: "Calle Ficticia 1\nCóbano, Puntarenas", copyLine: "Calle Ficticia 1" },
  map: {
    plusCode: "66XPVFC2+22",
    googleUrl: "https://www.google.com/maps/search/?api=1&query=9.6%2C-85.1",
    wazeUrl: "https://waze.com/ul?ll=9.6%2C-85.1&navigate=yes",
    uberUrl: null,
  },
  healthCenter: null,
  contact: { whatsapp: null, email: null, urgentPhone: null },
  extrasChannels: { whatsapp: false, email: false },
  blocks: [],
  extras: { visible: false },
  credit: false,
  cover: null,
} as GuestGuide;

const NO_WIFI = { network: null, fieldId: null, password: null };
const NO_TIMES = { ...guide.facts, checkInTime: null, checkoutTime: null };
const NO_CHECKIN = { rows: [], note: null, stepsSectionId: null };

const block = (html: string) => /<details class="arrival".*?<\/details>/.exec(html)?.[0] ?? "";
const homeOf = (value: GuestGuide, mapsKey: string | null = null) =>
  renderToStaticMarkup(<GuestHome guide={value} locale="es" t={t} mapsKey={mapsKey} />);

describe("«Llegada»'s summaries (spec 036b FR-033)", () => {
  it("uses the times, the network and the zone", () => {
    expect(arrivalSummaries(guide, t)).toEqual([
      { id: "checkin", title: "Check-in", summary: "Entrada 15:00 · Salida 10:00" },
      { id: "wifi", title: "Wi-Fi", summary: "Red CasaDemoCompleta" },
      { id: "directions", title: "Cómo llegar", summary: "Santa Teresa" },
    ]);
    const en = createGuestTranslator("en", guestEn);
    expect(arrivalSummaries(guide, en).map((row) => row.summary)).toEqual([
      "In 15:00 · Out 10:00",
      "Network CasaDemoCompleta",
      "Santa Teresa",
    ]);
  });

  it("falls back to the method, «Contraseña» and the address's first line", () => {
    const rows = arrivalSummaries(
      {
        ...guide,
        facts: NO_TIMES,
        wifi: { network: null, fieldId: WIFI_FIELD, password: null },
        zone: null,
      },
      t,
    );
    expect(rows.map((row) => row.summary)).toEqual([
      "Acceso: caja de llaves",
      "Contraseña",
      "Calle Ficticia 1",
    ]);
  });

  it("never carries a code or a password (AC-SEC-003)", () => {
    for (const value of [guide, { ...guide, wifi: { ...guide.wifi, network: null } }]) {
      const text = JSON.stringify(arrivalSummaries(value, t));
      expect(text).not.toContain("ClaveDePrueba");
      expect(text).not.toContain(LOCKBOX);
      expect(block(homeOf(value))).not.toContain("ClaveDePrueba");
      expect(block(homeOf(value))).not.toContain("data-field-id");
    }
  });

  it("leaves out empty rows, and the block when all three are", () => {
    expect(arrivalSummaries({ ...guide, wifi: NO_WIFI }, t).map((row) => row.id)).toEqual([
      "checkin",
      "directions",
    ]);
    const empty = { ...guide, facts: NO_TIMES, checkIn: NO_CHECKIN, wifi: NO_WIFI };
    const none = { ...empty, address: null, map: null };
    expect(hasArrival(none)).toBe(false);
    expect(homeOf(none)).not.toContain('class="arrival"');
    expect(homeOf(none)).not.toContain("<dialog");
  });
});

describe("«Llegada» on the home (spec 036b FR-032, FR-034 to FR-036)", () => {
  it("is open, with a heading that folds it and a row per part linking to its page and sheet", () => {
    const html = block(homeOf(guide));
    expect(html).toMatch(
      /^<details class="arrival" open=""><summary class="arrival-head"><h2 class="group-title" id="arrival-title">Llegada<\/h2>/,
    );
    expect(html.match(/<a class="row" [^>]*>/g)).toEqual([
      '<a class="row" href="/g/abc123/es/arrival#checkin" data-sheet="arrival-checkin">',
      '<a class="row" href="/g/abc123/es/arrival#wifi" data-sheet="arrival-wifi">',
      '<a class="row" href="/g/abc123/es/arrival#directions" data-sheet="arrival-directions">',
    ]);
    // FR-039: «Check-in» never breaks at its hyphen.
    expect(html).toContain('<span class="row-title"><span class="whole-word">Check-in</span>');
  });

  it("puts each part in its sheet: the code as a placeholder, the password with copy, the map waiting", () => {
    const html = homeOf(guide, "test-key");
    const sheet = (id: string) =>
      new RegExp(`<dialog class="sheet" id="${id}".*?</dialog>`).exec(html)?.[0] ?? "";
    expect(sheet("arrival-checkin")).toContain(`data-field-id="${LOCKBOX}"`);
    expect(sheet("arrival-checkin")).toContain("Entrada desde las 15:00");
    expect(sheet("arrival-wifi")).toContain(
      '<button type="button" class="copy copy-icon" data-copy="ClaveDePrueba" aria-label="Copiar contraseña del Wi-Fi" hidden="">',
    );
    const directions = sheet("arrival-directions");
    expect(directions).toContain('data-copy="Calle Ficticia 1" aria-label="Copiar dirección"');
    expect(directions).toMatch(
      /<iframe data-src="https:\/\/www\.google\.com\/maps\/embed\/v1\/place\?key=test-key/,
    );
    expect(directions).not.toMatch(/<iframe[^>]* src=/);
  });

  it("holds the same parts on the «Llegada» page, with the map loading there", () => {
    const html = renderToStaticMarkup(
      <ArrivalParts guide={guide} stepsHref="/g/abc123/es/steps" mapsKey="test-key" t={t} />,
    );
    const ids = ["checkin", "wifi", "directions"].map((id) => html.indexOf(`id="${id}"`));
    expect(ids.every((at) => at >= 0)).toBe(true);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    expect(html).toContain('href="/g/abc123/es/steps"');
    expect(html).toMatch(
      /<iframe src="https:\/\/www\.google\.com\/maps\/embed\/v1\/place\?key=test-key[^"]*" loading="lazy"/,
    );
  });
});

describe("the code card shared by the home and «Beneficios» (spec 036b FR-037)", () => {
  const base = "/g/abc123/es/benefits";
  const card = (code: CodeState, seeBusinesses = false) =>
    renderToStaticMarkup(
      <BenefitsCodeCard code={code} base={base} t={t} locale="es" seeBusinesses={seeBusinesses} />,
    );
  const ACTIVE: CodeState = {
    state: "active",
    code: "SA-7Q4M-2HXP",
    validUntil: "2026-12-14",
    qr: { size: 25, path: "M2 2h7V3H2z" },
  };
  // Today is 10 December 2026, so the dates read the same whatever year the tests run in.
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-10T18:00:00Z"), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("names the year of a last day that isn't in this one (spec 045 FR-B01)", () => {
    expect(card({ ...ACTIVE, validUntil: "2027-01-21" })).toContain(
      "Válido hasta el 21 de enero de 2027",
    );
    expect(card({ state: "expired", validUntil: "2025-12-01" })).toContain(
      "Venció el 1 de diciembre de 2025",
    );
  });

  it("draws the label, the code, its date, the QR link and sheet, and the points line", () => {
    const html = card(ACTIVE);
    expect(html).toContain('<h2 class="code-label" id="benefits-code">');
    expect(html).toContain("SA-7Q4M-2HXP");
    expect(html).toContain("Válido hasta el 14 de diciembre");
    expect(html).toContain(
      `<a class="button-tinted code-qr" href="${base}/code" data-sheet="code-sheet"`,
    );
    expect(html).toContain('<dialog class="sheet" id="code-sheet"');
    expect(html).toContain('class="qr"');
    expect(html).toContain("Tus puntos se ven con tu enlace de estadía");
    // «Canjear puntos» and the points link wait for a stay (FR-020).
    expect(html).toMatch(/<span data-benefits-stay="true" hidden="">/);
    expect(html).not.toContain('class="row-link"');
    expect(card(ACTIVE, true)).toContain(`<a class="row-link" href="${base}">`);
  });

  it("hides the QR link when there is no active code", () => {
    for (const code of [
      { state: "expired", validUntil: "2026-12-01" } as CodeState,
      { state: "none" } as CodeState,
    ]) {
      expect(card(code)).toMatch(/data-sheet="code-sheet" data-benefits-active="true" hidden=""/);
    }
  });
});
