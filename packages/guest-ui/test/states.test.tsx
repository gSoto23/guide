import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestGuide } from "@guidesk/contracts";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import {
  createGuestTranslator,
  GuestFrame,
  GuestHome,
  guideChrome,
  GuestSection,
  GuestViewContext,
  type GuestViewState,
} from "../src/index.js";

/**
 * Spec 032c R2 (T029): the guest page's parts as each guest sees them in the host's preview. The
 * stay link shows a sample stay and every code masked behind an inert «Mostrar código»; the
 * property link and a stay that ended show their notes. Without a state (the guide itself), the
 * markup is the one the guide's script fills in. Fictional data.
 */
const t = createGuestTranslator("es", guestEs);
const LOCKBOX = "00000000-0000-4000-8000-0000000000f1";
const doc = (text: string, fieldId?: string) => ({
  type: "doc" as const,
  content: [
    {
      type: "paragraph" as const,
      content: [
        { type: "text" as const, text },
        ...(fieldId ? [{ type: "lockedField" as const, attrs: { fieldId } }] : []),
      ],
    },
  ],
});
const arrival = {
  id: "00000000-0000-4000-8000-000000000001",
  kind: "arrival" as const,
  title: null,
  cover: null,
  items: [
    {
      id: "00000000-0000-4000-8000-000000000101",
      kind: "text" as const,
      language: "es" as const,
      translated: true,
      doc: doc("Abre la caja de llaves con ", LOCKBOX),
    },
  ],
};
const guide = {
  publicId: "preview",
  language: "es",
  languages: ["es", "en"],
  primaryLanguage: "es",
  propertyName: "Casa Prueba",
  zone: null,
  timeZone: "America/Costa_Rica",
  country: "CR",
  emergencyNumber: "911",
  facts: { checkInTime: "15:00", checkoutTime: "11:00", maxGuests: 4, address: null },
  publishedAt: null,
  sections: [arrival],
  lockedFields: [{ id: LOCKBOX, kind: "lockbox_code", label: "Caja de llaves", set: true }],
  wifi: { network: "CasaPrueba", fieldId: null, password: "ClaveDePrueba" },
  checkIn: { rows: [{ method: "keybox", fieldId: LOCKBOX }], note: null, stepsSectionId: null },
  benefits: null,
  address: null,
  map: null,
  healthCenter: null,
  contact: { whatsapp: null, email: null, urgentPhone: null },
  extrasChannels: { whatsapp: false, email: false },
  blocks: [{ id: arrival.id, kind: "arrival", title: null, photo: null }],
  extras: { visible: false },
  credit: false,
  cover: null,
} as GuestGuide;

function home(state: GuestViewState | null): string {
  return renderToStaticMarkup(
    <GuestViewContext value={state}>
      <GuestHome guide={guide} locale="es" t={t} mapsKey={null} />
    </GuestViewContext>,
  );
}

function block(state: GuestViewState | null): string {
  return renderToStaticMarkup(
    <GuestViewContext value={state}>
      <GuestSection guide={guide} locale="es" t={t} section={arrival} />
    </GuestViewContext>,
  );
}

const STAY = {
  checkInDate: "2026-12-14",
  checkInTime: "15:00",
  checkoutDate: "2026-12-17",
  checkoutTime: "11:00",
};
const INSIDE: GuestViewState = { state: "inside", stay: STAY };

/** Each end of the Check-in row keeps its words together (spec 045 FR-B03). */
const whole = (text: string) => text.replace(/ /g, "\u00a0");

describe("the guest page for each guest in the preview (spec 032c R2)", () => {
  // Today is 10 December 2026, so the dates read the same whatever year the tests run in.
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-10T18:00:00Z"), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the stay link's sample stay and masks every code behind «Mostrar código»", () => {
    const html = home(INSIDE);
    // Spec 040 item 17: the days sit in the Check-in row and its sheet; no stay card.
    expect(html).not.toContain("Tu estadía");
    expect(html).toContain(`${whole("14 dic, 15:00")} → ${whole("17 dic, 11:00")}`);
    expect(html).toContain("Entrada, desde las 15:00");
    expect(html).toContain("Lunes 14 de diciembre");
    expect(html).toContain("Salida, hasta las 11:00");
    expect(html).toContain("Jueves 17 de diciembre");
    expect(html).not.toContain("data-stay-times");
    expect(html).toContain('data-state="inside"');
    expect(html).toContain("••••");
    expect(html).toContain("Mostrar código");
    expect(block(INSIDE)).toContain("Mostrar código");
  });

  it("names the year of a day that isn't in this one (spec 045 FR-B01)", () => {
    const html = home({ state: "inside", stay: { ...STAY, checkoutDate: "2027-01-04" } });
    expect(html).toContain(`${whole("14 dic, 15:00")} → ${whole("4 ene 2027, 11:00")}`);
    expect(html).toContain("Lunes 14 de diciembre");
    expect(html).toContain("Lunes 4 de enero de 2027");
  });

  it("says the property link needs the stay link, and that a stay ended", () => {
    const property = home({ state: "public" });
    expect(property).not.toContain(" → ");
    expect(property).toContain("El código se ve con tu enlace de estadía.");
    expect(property).not.toContain("Mostrar código");
    const ended = block({ state: "ended" });
    expect(ended).toContain("Tu estadía terminó.");
    expect(ended).not.toContain("Mostrar código");
  });

  it("keeps a code inside its sentence as a chip, with one note after the paragraph (spec 036b FR-016)", () => {
    const inside = block(INSIDE);
    expect(inside).toMatch(
      /<p><span>Abre la caja de llaves con <\/span><span class="locked-field-ref"><span class="locked locked-chip" data-field-id="[^"]+" data-kind="lockbox_code" data-state="inside"><span class="locked-label"><svg[^]*?<\/svg><span class="visually-hidden">Caja de llaves<\/span><\/span><span class="locked-dots" aria-hidden="true">••••<\/span><button type="button" class="button-primary locked-show">Mostrar código<\/button><\/span><\/span><\/p><p class="locked-note" data-locked-note="true" aria-live="polite"><\/p><p class="locked-fallback">Tus datos de acceso también están en los mensajes de tu reserva\.<\/p>/,
    );
    const property = block({ state: "public" });
    expect(property.match(/class="locked-note"/g)).toHaveLength(1);
    expect(property).toContain(
      '<p class="locked-note" data-locked-note="true" aria-live="polite">El código se ve con tu enlace de estadía.</p>' +
        // Every locked state repeats this (spec 004 FR-030), outside the text the script replaces.
        '<p class="locked-fallback">Tus datos de acceso también están en los mensajes de tu reserva.</p>',
    );
    expect(block({ state: "ended" })).toContain(
      '<p class="locked-fallback">Tus datos de acceso también están en los mensajes de tu reserva.</p>',
    );
    expect(property).not.toContain("Mostrar código");
  });

  it("shows the copy buttons and the block's ask link, which the guide's script shows", () => {
    const copy = /<button[^>]*data-copy="ClaveDePrueba"[^>]*>/;
    const ask = /<p class="section-ask"[^>]*>/;
    expect(home(INSIDE).match(copy)?.[0]).not.toContain("hidden");
    expect(block(INSIDE).match(ask)?.[0]).not.toContain("hidden");
    // The guide itself: hidden until its script runs.
    expect(home(null).match(copy)?.[0]).toContain('hidden=""');
    expect(block(null).match(ask)?.[0]).toContain('hidden=""');
    // Spec 040 item 17: the stay's days, hidden until the script fills them; the house's times show.
    expect(home(null)).toMatch(/<li class="cell stay-day" data-stay-day="in" hidden=""/);
    expect(home(null)).toMatch(/<span class="row-sub" data-checkin-summary="">Entrada 15:00/);
    expect(home(null)).toContain('data-stay-times=""');
  });

  it("never carries a code's value", () => {
    for (const state of [INSIDE, { state: "public" } as const, { state: "ended" } as const, null]) {
      expect(home(state)).not.toContain("846251");
      expect(block(state)).not.toContain("846251");
    }
  });
});

function frame(props: { back?: { href: string; label: string }; pageTitle?: string }): string {
  return renderToStaticMarkup(
    <GuestFrame
      t={t}
      locale="es"
      guide={guideChrome({ guide, locale: "es" }, "/arrival")}
      chatAssets={{ script: "/chat.js", style: "/chat.css" }}
      {...props}
    >
      <p>Contenido</p>
    </GuestFrame>,
  );
}

describe("the frame's accessibility details (spec 036b FR-027, FR-029)", () => {
  it("starts with «Saltar al contenido» and gives the language button its state", () => {
    const html = frame({});
    expect(html).toMatch(/^<a class="skip" href="#main">Saltar al contenido<\/a>/);
    expect(html).toMatch(
      /<button type="button" class="bar-button bar-lang" popoverTarget="lang-menu" aria-expanded="false"/,
    );
    expect(html).toContain(
      '<a class="bar-name bar-house truncate-name" href="/g/preview/es">Casa Prueba</a>',
    );
    expect(html).not.toContain('class="crumb"');
  });

  it("says «Emergencia» and shows the language's code and name (spec 038 FR-008, FR-009)", () => {
    const html = frame({});
    expect(html).toMatch(
      /<a class="bar-button bar-emergency" href="\/g\/preview\/es\/emergency"><svg[^]*?<\/svg><span>Emergencia<\/span><\/a>/,
    );
    expect(html).not.toContain("SOS");
    expect(html).toContain('aria-label="Idioma: ES, Español. Cambiar idioma"');
    expect(html).toContain('<span class="bar-lang-name" lang="es">Español</span>');
    expect(html).toContain('<span class="bar-lang-code">ES</span>');
  });

  it("names a sub-page in a phone's bar, and keeps the house's name for a computer's", () => {
    const html = frame({
      back: { href: "/g/preview/es", label: "Inicio" },
      pageTitle: "Bienvenida y check-in",
    });
    expect(html).toContain(
      '<span class="bar-name bar-page truncate-name" aria-hidden="true">Bienvenida y check-in</span><a class="bar-name bar-house truncate-name" href="/g/preview/es">Casa Prueba</a>',
    );
    // Spec 038 FR-006, FR-009: the chevron with its spoken name in the bar, and the same link in
    // words over the page's title; the styles show one of them.
    expect(html).toMatch(
      /<a class="bar-back" href="\/g\/preview\/es"><svg[^]*?<\/svg><span class="visually-hidden">Inicio<\/span><\/a>/,
    );
    expect(html).toMatch(
      /<main id="main" class="main"><a class="crumb" href="\/g\/preview\/es"><svg[^]*?<\/svg>Inicio<\/a>/,
    );
  });
});
