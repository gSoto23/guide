import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GuestGuide } from "@guidesk/contracts";
import { fixtureGuide } from "../src/fixtures/guide.js";
import { ArrivalPage, EmergencyPage, SectionPage, HomePage } from "../src/pages/guide-pages.js";
import { translator } from "../src/i18n.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";
import { FIXED_ICONS } from "../src/assets.js";

/** What guests see (feature 004 T022): order, facts, placeholders, disclosures, languages. */
const assets = {
  script: "/a.js",
  style: "/a.css",
  chatScript: "/c.js",
  chatStyle: "/c.css",
  tvStyle: "/assets/tv.test.css",
  whiteLogo: "/assets/logo-white.test.svg",
  icons: FIXED_ICONS,
  publicDir: "/tmp",
};

function render(guide: GuestGuide, sectionId?: string, mapsKey: string | null = null): string {
  const input = { t: translator(guide.language), locale: guide.language, assets, guide, mapsKey };
  if (sectionId === "arrival") return renderToString(<ArrivalPage {...input} />);
  return renderToString(
    sectionId ? <SectionPage {...input} sectionId={sectionId} /> : <HomePage {...input} />,
  );
}

/** The home's «Llegada» block alone: its rows and summaries, without the sheets after it. */
const arrivalBlock = (html: string) =>
  /<details class="arrival".*?<\/details>/.exec(html)?.[0] ?? "";

const base = fixtureGuide(FIXTURE_PUBLIC_ID, "es")!;

describe("guide pages", () => {
  it("hands the script the ended-stay notice with its {date}, like its other dated texts (spec 045 FR-E02)", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const html = render(base);
      expect(html).toContain(
        '"notice.benefitsOnly":"Tu estadía ya terminó. Tus descuentos siguen activos hasta el {date}."',
      );
      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
  });

  it("shows a block's photo under its title on the block page (spec 032b R2)", () => {
    const wifi = base.sections.find((section) => section.kind === "wifi")!;
    const photo = {
      kind: "image" as const,
      url: "/api/v1/guest/media/x/m/large",
      smallUrl: "/api/v1/guest/media/x/m/small",
      width: 1600,
      height: 1200,
    };
    const guide: GuestGuide = {
      ...base,
      sections: base.sections.map((section) =>
        section.id === wifi.id ? { ...section, cover: photo } : section,
      ),
    };
    const html = render(guide, wifi.id);
    expect(html).toContain('class="hero hero-block"');
    expect(html).toContain('src="/api/v1/guest/media/x/m/small"');
    expect(html).toMatch(/<img[^>]*alt=""/);
    expect(html).toMatch(/<h1 class="title hero-text hero-title" id="page-title">/);
    expect(render(base, wifi.id)).not.toContain('class="hero');
  });

  it("shows the home in the GH-1 order: «Llegada», the code card, tiles, install (spec 036b FR-032)", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    const order = [
      'id="page-title"',
      'id="arrival-title"',
      'id="benefits-code"',
      'id="blocks-title"',
      'id="install"',
      'class="foot"',
    ].map((marker) => html.indexOf(marker));
    expect(order.every((position) => position > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The rows' sheets and the QR's, closed until the script opens them.
    for (const id of ["arrival-checkin", "arrival-wifi", "arrival-directions", "code-sheet"]) {
      expect(html).toContain(`<dialog class="sheet" id="${id}"`);
    }
    expect(html).not.toContain("quick-action");
    expect(html).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/emergency"`);
    expect(html).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/en"`);
  });

  it("puts «Compartir con tu grupo» under the code card, shown by the script, with its sheet (spec 044 FR-C01, FR-C02, FR-C06)", () => {
    const html = render(base);
    const card = html.indexOf('id="benefits-code"');
    expect(card).toBeGreaterThan(0);
    expect(html.indexOf("data-share-open")).toBeGreaterThan(card);
    expect(html).toContain(
      '<button type="button" class="row" data-share-open="" aria-haspopup="dialog" hidden="">',
    );
    const sheet = /<dialog class="sheet" id="share-sheet"[^>]*>(.*?)<\/dialog>/s.exec(html)?.[1];
    expect(sheet).toContain("Comparte la guía con tu grupo");
    expect(sheet).toContain(
      "Compártela solo con quienes se quedan contigo. Incluye información delicada, como la clave del Wi-Fi y los códigos de la puerta.",
    );
    expect(sheet).toContain(
      'data-share-text="Casa Demo: la guía de nuestra estadía. Ábrela en tu celular."',
    );
    // The link itself only comes when the sheet opens; the buttons wait for the script.
    expect(sheet).not.toContain("/s/");
    expect(sheet).toMatch(/data-share-send="" hidden=""/);
    expect(sheet).toMatch(/data-share-copy="" hidden=""/);
    expect(sheet).not.toContain("código de confirmación");
    expect(render({ ...base, share: { codeRequired: true } })).toContain(
      "Para ver los códigos de la casa les pedirán el código de confirmación de la reserva.",
    );
    for (const guide of [
      { ...base, share: null },
      { ...base, benefits: null },
    ]) {
      expect(render(guide)).not.toContain("share-sheet");
    }
    const en = render(fixtureGuide(FIXTURE_PUBLIC_ID, "en")!);
    expect(en).toContain("Share with your group");
    expect(en).toContain("Everyone adds to the same points");
  });

  it("puts «Llegada» open with three rows that open sheets, beside the code card (GH-2, FR-032 to FR-036)", () => {
    const html = render(base);
    expect(html).toMatch(/<div class="home-top"><details class="arrival" open="">/);
    expect(html).toMatch(
      /<\/details><div class="home-benefits"><section class="card benefit-card code-card"/,
    );
    const block = arrivalBlock(html);
    const home = `/g/${FIXTURE_PUBLIC_ID}/es`;
    const rows = block.match(/<a class="row" href="[^"]+" data-sheet="[^"]+">/g) ?? [];
    expect(rows).toEqual([
      `<a class="row" href="${home}/arrival#checkin" data-sheet="arrival-checkin">`,
      `<a class="row" href="${home}/arrival#wifi" data-sheet="arrival-wifi">`,
      `<a class="row" href="${home}/arrival#directions" data-sheet="arrival-directions">`,
    ]);
    // FR-033: the times, the network and the zone; «Check-in» kept whole.
    expect(block).toContain('<span class="whole-word">Check-in</span>');
    expect(block).toContain(
      '<span class="row-sub" data-checkin-summary="">Entrada 15:00 · Salida 11:00</span>',
    );
    expect(block).toContain('<span class="row-sub">Red CasaDemoCompleta</span>');
    expect(block).toContain('<span class="row-sub">Sámara, Nicoya</span>');
    // Rows with nothing to show are left out, and so is the block.
    const bare = render({
      ...base,
      wifi: { network: null, fieldId: null, password: null },
      address: null,
      map: null,
    });
    expect(arrivalBlock(bare).match(/data-sheet=/g)).toHaveLength(1);
    expect(bare).not.toContain('id="arrival-wifi"');
    const empty = render({
      ...base,
      facts: { ...base.facts, checkInTime: null, checkoutTime: null },
      checkIn: { rows: [], note: null, stepsSectionId: null },
      wifi: { network: null, fieldId: null, password: null },
      address: null,
      map: null,
    });
    expect(empty).not.toContain('class="arrival"');
  });

  it("never puts a code or a password in a summary (AC-SEC-003)", () => {
    const html = render({
      ...base,
      wifi: { network: null, fieldId: null, password: "Palmera77" },
      zone: null,
    });
    const block = arrivalBlock(html);
    expect(block).not.toContain("Palmera77");
    expect(block).toContain('<span class="row-sub">Contraseña</span>');
    // No zone: the address's first line.
    expect(block).toContain('<span class="row-sub">Calle Ficticia 1</span>');
    // No times: the first access method; the code stays a placeholder in the sheet.
    const method = arrivalBlock(
      render({ ...base, facts: { ...base.facts, checkInTime: null, checkoutTime: null } }),
    );
    expect(method).toContain(
      '<span class="row-sub" data-checkin-summary="">Acceso: caja de llaves</span>',
    );
    expect(method).not.toContain("data-field-id");
  });

  it("serves the «Llegada» page with the three parts, and sends the guest home when empty (FR-036)", async () => {
    const page = render(base, "arrival");
    const order = ['id="checkin"', 'id="wifi"', 'id="directions"'].map((marker) =>
      page.indexOf(marker),
    );
    expect(order.every((position) => position > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(page).toContain("<title>Llegada · Casa Demo</title>");
    const response = await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es/arrival`));
    expect(response.status).toBe(200);
  });

  it("ends «Recomendaciones locales» with the network's discounts when the house has them (spec 036b FR-021)", () => {
    const id = "00000000-0000-4000-8000-000000000007";
    const page = render(base, id);
    expect(page).toMatch(
      new RegExp(
        `<a class="row" href="/g/${FIXTURE_PUBLIC_ID}/es/benefits">.*Ver comercios con descuento`,
      ),
    );
    expect(page.indexOf("Ver comercios con descuento")).toBeGreaterThan(
      page.indexOf('class="items"'),
    );
    expect(render({ ...base, benefits: null }, id)).not.toContain("Ver comercios con descuento");
    expect(render(base, "00000000-0000-4000-8000-000000000001")).not.toContain(
      "Ver comercios con descuento",
    );
  });

  it("puts the zone under the house's name, and leaves it out when unknown (FR-001)", () => {
    expect(render(base)).toContain(
      '<hgroup class="page-head"><h1 class="title" id="page-title">Casa Demo</h1><p class="zone">Sámara, Nicoya</p></hgroup>',
    );
    const unknown = render({ ...base, zone: null });
    expect(unknown).toContain(
      '<hgroup class="page-head"><h1 class="title" id="page-title">Casa Demo</h1></hgroup>',
    );
    expect(unknown).not.toContain('class="zone"');
  });

  it("builds the check-in card: times, method rows, codes as placeholders, the note (FR-002, FR-003)", () => {
    const html = render(base);
    expect(html).toContain("Entrada desde las 15:00");
    expect(html).toContain("Salida hasta las 11:00");
    expect(html).toContain("Acceso: caja de llaves");
    expect(html).toContain('data-field-id="00000000-0000-4000-8000-0000000000f1"');
    expect(html).toContain("El código se ve con tu enlace de estadía.");
    expect(html).toContain("<q>La caja está junto a la puerta azul.</q>");
    expect(html).not.toContain("Ver los pasos con fotos");
    const both = render({
      ...base,
      checkIn: {
        rows: [
          { method: "gate", fieldId: "00000000-0000-4000-8000-0000000000f2" },
          { method: "keybox", fieldId: null },
        ],
        note: null,
        stepsSectionId: "00000000-0000-4000-8000-000000000001",
      },
    });
    expect(both.indexOf("Acceso: código de portón")).toBeLessThan(
      both.indexOf("Acceso: caja de llaves"),
    );
    expect(both).toContain('data-kind="gate_code"');
    expect(both.match(/data-field-id=/g)).toHaveLength(1);
    expect(both).toContain(
      `href="/g/${FIXTURE_PUBLIC_ID}/es/00000000-0000-4000-8000-000000000001"`,
    );
    expect(both).toContain("Ver los pasos con fotos");
  });

  it("shows the Wi-Fi network with Copiar, and the password public or as a placeholder", () => {
    const html = render(base);
    expect(html).toContain('<span class="value">CasaDemoCompleta</span>');
    // FR-039: an icon-only copy button named by its field (WCAG 2.4.6), so the value keeps the row.
    expect(html).toMatch(
      /<button type="button" class="copy copy-icon" data-copy="CasaDemoCompleta" aria-label="Copiar red del Wi-Fi" hidden=""><svg[^>]*>.*?<\/svg><\/button>/,
    );
    const open = render({
      ...base,
      wifi: {
        network: "CasaDemo",
        fieldId: "00000000-0000-4000-8000-0000000000f3",
        password: "Palmera77",
      },
    });
    expect(open).toContain('data-copy="Palmera77" aria-label="Copiar contraseña del Wi-Fi"');
    const locked = render({
      ...base,
      wifi: { network: null, fieldId: "00000000-0000-4000-8000-0000000000f3", password: null },
    });
    expect(locked).toContain('data-field-id="00000000-0000-4000-8000-0000000000f3"');
    const none = render({ ...base, wifi: { network: null, fieldId: null, password: null } });
    expect(none).not.toContain('id="arrival-wifi"');
  });

  it("prints the address with copy and the map buttons, never Apple Maps, and no frame without a key (FR-004, FR-027, FR-040)", () => {
    const html = render(base);
    expect(html).toContain('<span class="address-part">Calle Ficticia 1</span>');
    expect(html).toContain('<span class="address-part">Sámara, Nicoya, Guanacaste, 50205</span>');
    expect(html).toContain(
      'data-copy="Calle Ficticia 1; Sámara, Nicoya, Guanacaste, 50205" aria-label="Copiar dirección"',
    );
    // Spec 047 FR-C01: «Dirección física», without the immigration form's line.
    expect(html).toContain('<span class="value-label">Dirección física</span>');
    expect(html).not.toContain("Para el formulario de migración");
    expect(html).toContain(
      'href="https://www.google.com/maps/search/?api=1&amp;query=9.87%2C-85.55"',
    );
    expect(html).toContain('href="https://waze.com/ul?ll=9.87%2C-85.55&amp;navigate=yes"');
    // GH-3, V2b-3 = B: buttons named «Abrir en Google Maps», «Abrir en Waze» and «Pedir un Uber»,
    // each showing its mark (ADR-0011 amendment, 2026-12-15) and the app's name.
    expect(html).toMatch(
      /<a class="button-secondary map-link map-link-uber" href="https:\/\/m\.uber\.com\/looking\?[^"]*"[^>]*aria-label="Pedir un Uber"><img src="data:image\/svg\+xml;base64,[^"]+" alt="" width="24" height="24" decoding="async" class="map-mark"\/><span>Uber<\/span><\/a>/,
    );
    expect(html).not.toContain("maps.apple.com");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("map-box");
    const external = html.match(/<a class="button-secondary map-link[^"]*"[^>]*>/g) ?? [];
    expect(external).toHaveLength(3);
    for (const tag of external) expect(tag).toContain('rel="noopener noreferrer"');
    expect(external.map((tag) => /aria-label="([^"]+)"/.exec(tag)?.[1])).toEqual([
      "Abrir en Google Maps",
      "Abrir en Waze",
      "Pedir un Uber",
    ]);
    const noPin = render(
      {
        ...base,
        map: { ...base.map!, plusCode: null, uberUrl: null },
      },
      undefined,
      "test-maps-key",
    );
    expect(noPin).not.toContain("<iframe");
    expect(noPin).not.toContain("Pedir un Uber");
  });

  it("draws the map frame with a pin and a key, waiting in the home's sheet (FR-006, AC-SEC-004)", () => {
    const url =
      "https://www.google.com/maps/embed/v1/place?key=test-maps-key&amp;q=66XPVFC2%2B22&amp;zoom=16&amp;language=es";
    // On the home the frame waits in `data-src` until «Cómo llegar» opens.
    const home = /<iframe[^>]*>/.exec(render(base, undefined, "test-maps-key"))?.[0] ?? "";
    expect(home).toContain(`data-src="${url}"`);
    expect(home).not.toMatch(/ src=/);
    // On the «Llegada» page it loads lazily as before.
    const html = render(base, "arrival", "test-maps-key");
    const frame = /<iframe[^>]*>/.exec(html)?.[0] ?? "";
    expect(frame).toContain(`src="${url}"`);
    expect(frame).toContain('loading="lazy"');
    expect(frame).toContain('referrerPolicy="strict-origin-when-cross-origin"');
    expect(frame).toContain('title="Mapa de Casa Demo"');
    expect(frame).toContain('allowFullScreen=""');
    expect(html.indexOf('class="map-box"')).toBeGreaterThan(html.indexOf("address-text"));
  });

  it("puts a placeholder with the address under the frame, for when it cannot load (US1 scenario 7)", () => {
    const html = render(base, undefined, "test-maps-key");
    const box = /<div class="map-box">(.*?)<\/div>/.exec(html)?.[1] ?? "";
    expect(box).toMatch(
      /^<p class="map-placeholder" aria-hidden="true"><svg[^>]*>.*?<\/svg><span>Calle Ficticia 1<\/span><span>Sámara, Nicoya, Guanacaste, 50205<\/span><\/p><iframe /,
    );
    // A pin with no written address: the house's name stands in.
    const pinOnly = render({ ...base, address: null }, undefined, "test-maps-key");
    expect(pinOnly).toMatch(
      /<p class="map-placeholder"[^>]*><svg.*?<\/svg><span>Casa Demo<\/span><\/p>/,
    );
    // The links stay, whatever the frame does.
    expect(pinOnly).toContain(
      '<a class="button-secondary map-link map-link-waze" href="https://waze.com/ul?ll=9.87%2C-85.55',
    );
  });

  it("lists every block but emergency as a tile link, with its photo when set (FR-007)", () => {
    const html = render({
      ...base,
      blocks: [
        {
          id: "00000000-0000-4000-8000-000000000003",
          kind: "house_rules",
          title: null,
          photo: {
            url: "/api/v1/guest/media/x/m/large",
            smallUrl: null,
            width: null,
            height: null,
            alt: "",
          },
        },
        {
          id: "00000000-0000-4000-8000-000000000008",
          kind: "custom",
          title: "Piscina",
          photo: null,
        },
      ],
    });
    const tiles = html.match(/<a class="tile[^"]*" href="[^"]+">/g) ?? [];
    expect(tiles).toEqual([
      `<a class="tile tile-with-photo" href="/g/${FIXTURE_PUBLIC_ID}/es/00000000-0000-4000-8000-000000000003">`,
      `<a class="tile" href="/g/${FIXTURE_PUBLIC_ID}/es/00000000-0000-4000-8000-000000000008">`,
    ]);
    expect(html).toContain('<span class="tile-title">Normas de la casa</span>');
    expect(html).toContain('<span class="tile-title">Piscina</span>');
    expect(html).not.toContain('<span class="tile-title">Emergencias y contactos</span>');
  });

  it("puts the language button with the current language and a menu in the bar", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(html).toContain('popoverTarget="lang-menu"');
    expect(html).toMatch(/aria-label="Idioma: ES, Español\. Cambiar idioma"/);
    expect(html).toMatch(/<span class="menu-item" aria-current="true" lang="es">Español/);
    expect(html).toMatch(
      /<a class="menu-item" href="[^"]+\/en" hrefLang="en" lang="en" data-switch-locale="en">English<\/a>/,
    );
    expect(html).toContain("<span>Emergencia</span></a>");
  });

  it("renders locked fields as placeholders with their label and every state text for the script", () => {
    const html = render(base, "00000000-0000-4000-8000-000000000001");
    expect(html).toContain('data-field-id="00000000-0000-4000-8000-0000000000f1"');
    expect(html).toContain("Código de la caja");
    expect(html).toContain("El código se ve con tu enlace de estadía.");
    // Spec 047 FR-C02: the booking-messages line is no longer under the codes; the script keeps it
    // for the confirmation-code form, so it stays among its texts.
    const texts = /<script type="application\/json" id="guest-texts">(.*?)<\/script>/s.exec(html);
    expect(texts?.[1]).toContain(
      "Tus datos de acceso también están en los mensajes de tu reserva.",
    );
    expect(html.replace(texts?.[0] ?? "", "")).not.toContain("mensajes de tu reserva");
    expect(html).toContain("Disponible desde el {date}.");
  });

  it("shows a public Wi-Fi password with Copy, and 'Ask your host' for a field without a value", () => {
    const guide: GuestGuide = {
      ...base,
      wifi: {
        network: null,
        fieldId: "00000000-0000-4000-8000-0000000000f1",
        password: "TEST-0000",
      },
    };
    expect(render(guide, "00000000-0000-4000-8000-000000000001")).toContain(
      'data-copy="TEST-0000" aria-label="Copiar contraseña del Wi-Fi"',
    );
    const unset: GuestGuide = {
      ...base,
      lockedFields: base.lockedFields.map((field) => ({ ...field, set: false })),
    };
    const html = render(unset, "00000000-0000-4000-8000-000000000001");
    expect(html).toContain("Pregúntale a tu anfitrión.");
    expect(html).not.toContain("data-field-id");
  });

  it("renders a block's photo and steps, then its video and PDF, the assistant and more of the guide (spec 026 US4, spec 040 item 2)", () => {
    const paragraphs = (...texts: string[]) => ({
      type: "doc" as const,
      content: texts.map((text) => ({
        type: "paragraph" as const,
        content: [{ type: "text" as const, text }],
      })),
    });
    const media = (id: string, kind: "image" | "video" | "document", bytes?: number) => ({
      kind,
      url: `/api/v1/guest/media/${FIXTURE_PUBLIC_ID}/${id}/${kind === "image" ? "large" : "original"}`,
      smallUrl: kind === "image" ? `/api/v1/guest/media/${FIXTURE_PUBLIC_ID}/${id}/small` : null,
      width: kind === "document" ? null : 1200,
      height: kind === "document" ? null : 800,
      ...(bytes ? { bytes } : {}),
    });
    const item = (id: string, kind: GuestGuide["sections"][number]["items"][number]["kind"]) => ({
      id: `00000000-0000-4000-8000-0000000003${id}`,
      kind,
      language: "es" as const,
      translated: true,
      doc: null,
    });
    const sectionId = "00000000-0000-4000-8000-000000000301";
    const guide: GuestGuide = {
      ...base,
      sections: [
        {
          id: sectionId,
          kind: "arrival",
          title: null,
          cover: null,
          items: [
            {
              ...item("10", "video"),
              doc: paragraphs("Así se abre la caja de llaves."),
              media: media("a1", "video"),
            },
            { ...item("11", "image"), media: media("a2", "image") },
            {
              ...item("12", "step"),
              doc: paragraphs("Abrí el portón", "El control está junto a la puerta."),
              media: media("a3", "image"),
            },
            { ...item("13", "step"), doc: paragraphs("Subí al segundo piso"), media: null },
            { ...item("14", "step"), doc: paragraphs("Abrí la caja", "Está a la derecha.") },
            {
              ...item("15", "document"),
              doc: paragraphs("Reglamento del condominio"),
              media: media("a4", "document", 1_258_291),
            },
          ],
        },
      ],
    };
    const html = render(guide, sectionId);
    const video = html.match(/<video[^>]*>/)?.[0] ?? "";
    expect(video).toContain('preload="metadata"');
    // The poster is the block's first image, at its small size.
    expect(video).toContain(`poster="/api/v1/guest/media/${FIXTURE_PUBLIC_ID}/a2/small"`);
    expect(html).toMatch(/<figcaption>Así se abre la caja de llaves\.<\/figcaption>/);
    const steps = html.match(/<ol class="steps" start="1" role="list">([\s\S]*?)<\/ol>/)?.[1] ?? "";
    expect(steps.match(/<li class="step"/g)).toHaveLength(3);
    expect(steps).toContain('alt="Foto del paso 1"');
    // The list has no markers: the drawn number is the one screen readers hear.
    expect(steps).toContain('<span class="step-number">2</span>');
    expect(steps).not.toContain('aria-hidden="true">2<');
    expect(steps).toContain("Subí al segundo piso");
    expect(html).toMatch(
      new RegExp(
        `<a class="document-row" href="/api/v1/guest/media/${FIXTURE_PUBLIC_ID}/a4/original" target="_blank" rel="noopener"`,
      ),
    );
    // Spec 040 item 2: a PDF badge, the title and the size.
    expect(html).toContain('<span class="document-badge" lang="es">PDF</span>');
    expect(html).toContain('<span class="muted document-meta" lang="es">1,2 MB</span>');
    expect(html).toContain("Abrir");
    // Without a known size the row says only «PDF».
    const sizeless = render(
      {
        ...guide,
        sections: guide.sections.map((section) => ({
          ...section,
          items: section.items.map((one) =>
            one.kind === "document" ? { ...one, media: media("a4", "document") } : one,
          ),
        })),
      },
      sectionId,
    );
    expect(sizeless).not.toContain("document-meta");
    expect(sizeless).not.toContain("KB");
    // Spec 036b FR-013: each photo lists its variants at their real widths.
    expect(html).toContain(
      `srcSet="/api/v1/guest/media/${FIXTURE_PUBLIC_ID}/a2/small 640w, /api/v1/guest/media/${FIXTURE_PUBLIC_ID}/a2/large 1200w" sizes="(min-width: 46rem) 46rem, 100vw"`,
    );
    // Spec 040 item 2: the photo, «Paso a paso», then «Video» and «Documentos» beside them, then
    // the assistant and «Más de la guía».
    const order = [
      "/a2/large 1200w",
      ">Paso a paso</h2>",
      '<ol class="steps"',
      ">Video</h2>",
      "<video",
      ">Documentos</h2>",
      "document-row",
      'class="section-ask"',
      ">Más de la guía</h2>",
    ].map((marker) => html.indexOf(marker));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('<div class="block-page block-page-media">');
    expect(html).toMatch(/<p class="section-ask" hidden="" data-ask-link="true">/);
    expect(html).toContain('<span class="ask-card-title">¿Te queda una duda?</span>');
    expect(html).toContain('<span class="ask-card-sub">Pregúntale al asistente</span>');
    // «Más de la guía»: the next three blocks in the home's order, never this one.
    const more = html.match(/aria-labelledby="block-more">([\s\S]*?)<\/section>/)?.[1] ?? "";
    const others = guide.blocks.filter((block) => block.id !== sectionId).slice(0, 3);
    expect(others.length).toBeGreaterThan(0);
    expect(more.match(/<a class="row"/g)).toHaveLength(others.length);
    expect(more).not.toContain(`/${sectionId}"`);
  });

  it("numbers steps on the emergency page in one list, going on after other items (audit S9)", () => {
    const step = (id: string, text: string) => ({
      id: `00000000-0000-4000-8000-0000000005${id}`,
      kind: "step" as const,
      language: "es" as const,
      translated: true,
      doc: {
        type: "doc" as const,
        content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
      },
      media: null,
    });
    const guide: GuestGuide = {
      ...base,
      sections: base.sections.map((section) =>
        section.kind === "emergency"
          ? {
              ...section,
              items: [
                step("11", "Cierra la llave del gas"),
                step("12", "Sal por la puerta de atrás"),
                ...section.items,
                step("13", "Espera en la calle"),
              ],
            }
          : section,
      ),
    };
    const html = renderToString(
      <EmergencyPage t={translator("es")} locale="es" assets={assets} guide={guide} />,
    );
    const lists = html.match(/<ol class="steps"[^>]*>/g) ?? [];
    expect(lists).toEqual([
      '<ol class="steps" start="1" role="list">',
      '<ol class="steps" start="3" role="list">',
    ]);
    const numbers = [...html.matchAll(/<span class="step-number">(\d+)<\/span>/g)].map((m) => m[1]);
    expect(numbers).toEqual(["1", "2", "3"]);
  });

  it("links the check-in card to the steps when the arrival block has them (R14)", () => {
    const stepsSectionId = base.sections.find((section) => section.kind === "arrival")!.id;
    const html = render({ ...base, checkIn: { ...base.checkIn, stepsSectionId } });
    expect(html).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/${stepsSectionId}"`);
    expect(html).toContain("Ver los pasos con fotos");
    expect(render(base)).not.toContain("Ver los pasos con fotos");
  });

  it("discloses benefits, marks untranslated items, and keeps links safe", () => {
    const guide: GuestGuide = {
      ...base,
      sections: [
        {
          id: "00000000-0000-4000-8000-000000000009",
          kind: "local_recommendations",
          title: null,
          cover: null,
          items: [
            {
              id: "00000000-0000-4000-8000-000000000901",
              kind: "recommendation",
              language: "es",
              translated: true,
              doc: null,
              recommendation: {
                name: "Soda La Palma",
                category: "restaurant",
                url: "javascript:alert(1)",
                address: null,
                benefit: true,
                benefitKind: "commission",
                personalTip: false,
              },
            },
            {
              id: "00000000-0000-4000-8000-000000000902",
              kind: "text",
              language: "en",
              translated: false,
              doc: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [
                      {
                        type: "text",
                        text: "Menu",
                        marks: [{ type: "link", attrs: { href: "https://example.com/menu" } }],
                      },
                      { type: "text", text: " <script>alert(1)</script>" },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const html = render(guide, "00000000-0000-4000-8000-000000000009");
    expect(html).toContain(
      "Tu anfitrión podría recibir una comisión u otro beneficio de este lugar.",
    );
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain(
      'href="https://example.com/menu" rel="noopener noreferrer nofollow" target="_blank"',
    );
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("Todavía no está traducido.");
    expect(html).toContain('lang="en"');
  });

  it("hides the language switch when the guide has one language", () => {
    const html = render({ ...base, languages: ["es"] });
    expect(html).not.toContain("data-switch-locale");
  });

  it("has no Nearby tab: the tab bar holds Inicio, Benefits, Extras and Chat (spec 028 FR-010)", async () => {
    for (const locale of ["es", "en"] as const) {
      const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/${locale}`))).text();
      const tabbar = /<nav class="tabbar"[^>]*>(.*?)<\/nav>/s.exec(html)?.[1] ?? "";
      const tabs = tabbar.match(/<(?:a|button)[^>]*class="tab[^"]*"[^>]*>/g) ?? [];
      expect(tabs).toHaveLength(4);
      expect(tabs[0]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}"`);
      expect(tabs[1]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}/benefits"`);
      expect(tabs[2]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}/extras"`);
      expect(tabs[3]).toContain("data-ask");
      expect(tabbar).not.toMatch(/Cerca|Nearby|Explor/);
      expect(html).not.toContain("/explore");
      // Spec 036b FR-008: the top bar holds the same four, the current page marked.
      const topnav = /<nav class="topnav"[^>]*>(.*?)<\/nav>/s.exec(html)?.[1] ?? "";
      const links = topnav.match(/<(?:a|button)[^>]*class="topnav-link[^"]*"[^>]*>/g) ?? [];
      expect(links).toHaveLength(4);
      expect(links[0]).toContain('aria-current="page"');
      expect(links[1]).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/${locale}/benefits"`);
      expect(links[3]).toContain("data-ask");
    }
  });

  it("shows a host recommendation in its guide section (spec 025 FR-011)", async () => {
    const section = base.sections.find((candidate) => candidate.kind === "local_recommendations");
    expect(section).toBeDefined();
    const handle = fixtureHandler();
    const home = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(home).toContain(`href="/g/${FIXTURE_PUBLIC_ID}/es/${section!.id}"`);
    expect(home).toContain('<span class="tile-title">Recomendaciones locales</span>');
    const page = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es/${section!.id}`))).text();
    expect(page).toContain(
      '<div class="card recommendation"><h3 class="recommendation-name">Soda de ejemplo</h3>',
    );
    expect(page).toContain("Recomendación personal de tu anfitrión");
    const english = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/en/${section!.id}`))).text();
    expect(english).toContain('<h3 class="recommendation-name">Sample diner</h3>');
  });

  it("orders the emergency page: 911, the address, the health center, the host (spec 026 T079)", () => {
    const emergency = (guide: GuestGuide) =>
      renderToString(
        <EmergencyPage
          t={translator(guide.language)}
          locale={guide.language}
          assets={assets}
          guide={guide}
          mapsKey="test-key"
        />,
      );
    const html = emergency(base);
    const order = [
      'href="tel:911"',
      'id="emergency-address-title"',
      'id="health-center-title"',
      'id="urgent-contact-title"',
    ].map((marker) => html.indexOf(marker));
    expect(order.every((position) => position > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The address to read out, with Copiar and «Abrir en el mapa»; never a map frame here.
    expect(html).toContain(
      'data-copy="Calle Ficticia 1; Sámara, Nicoya, Guanacaste, 50205" aria-label="Copiar dirección"',
    );
    expect(html).toMatch(
      /<a class="button-secondary" href="https:\/\/www.google.com\/maps\/search\/\?api=1&amp;query=9.87%2C-85.55" target="_blank" rel="noopener noreferrer">Abrir en el mapa<\/a>/,
    );
    expect(html).not.toContain("<iframe");
    expect(html).toContain("Clínica Ficticia de Sámara");
    expect(html).toContain("Abierta 24 horas");
    expect(html).toContain("a 4,2 km en línea recta");
    expect(html).toContain(">Cómo llegar</a>");
    expect(html).toContain('href="tel:+50622220000"');
    expect(html).toMatch(/href="tel:\+50688887777"><svg[^>]*>.*?<\/svg>Llamar a tu anfitrión<\/a>/);
    expect(html).toContain('class="button-whatsapp" href="https://wa.me/50688887777"');
    // Meta's glyph beside the label (spec 026 follow-up); the label still names WhatsApp.
    expect(html).toMatch(
      /href="https:\/\/wa\.me\/50688887777"[^>]*><svg [^>]*class="whatsapp-glyph">/,
    );
    const english = emergency(fixtureGuide(FIXTURE_PUBLIC_ID, "en")!);
    expect(english).toContain("4.2 km in a straight line");
    expect(english).toContain("Call your host");

    // No health center and no WhatsApp: those parts are left out, the rest still shows.
    const bare = emergency({
      ...base,
      healthCenter: null,
      contact: { whatsapp: null, email: null, urgentPhone: "50622223333" },
    });
    expect(bare).not.toContain('id="health-center-title"');
    expect(bare).not.toContain("wa.me");
    expect(bare).toContain('href="tel:+50622223333"');
    expect(bare).toContain('id="emergency-address-title"');

    // A pin with no written address still opens the map (audit S10, FR-015); nothing to copy.
    const pinOnly = emergency({ ...base, address: null });
    expect(pinOnly).toContain('id="emergency-address-title"');
    expect(pinOnly).toMatch(
      /<a class="button-secondary" href="https:\/\/www.google.com\/maps\/search\/\?api=1&amp;query=9.87%2C-85.55"[^>]*>Abrir en el mapa<\/a>/,
    );
    expect(pinOnly).not.toContain("address-text");
    expect(pinOnly).not.toContain('data-copy="Calle');
    // Neither an address nor a pin: no address card.
    expect(emergency({ ...base, address: null, map: null })).not.toContain(
      'id="emergency-address-title"',
    );
  });

  it("shows the access method without its code outside a stay (spec 026 T079, FR-014)", () => {
    const html = render(base);
    expect(html).toContain("El código se ve con tu enlace de estadía.");
    expect(html).not.toContain("846251");
  });

  it("shows the emergency number with a call link", async () => {
    const html = await (await fixtureHandler()(get(`/g/${FIXTURE_PUBLIC_ID}/en/emergency`))).text();
    expect(html).toContain('href="tel:911"');
    expect(html).toContain("Call 911");
  });
});
