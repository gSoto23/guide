import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Accessibility checks with axe (spec 001 T104, NFR-12): WCAG 2.2 A and AA rules on the auth,
 * onboarding, settings, and invitation screens, in Spanish and English.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function newPage(browser: Browser, locale = "es-CR"): Promise<Page> {
  const context = await browser.newContext({ baseURL: PORTAL_URL, locale });
  return context.newPage();
}

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

test("auth, onboarding, settings, and invitation screens have no WCAG A/AA violations", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("a11y");
  const page = await newPage(browser);

  await page.goto("/es/sign-in");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Spec 036b FR-023: the tab's title, and the button stays enabled with an inline error.
  await expect(page).toHaveTitle("Entrar · Guidesk");
  const field = page.getByLabel("Tu correo");
  await field.fill("nombre@ejemplo");
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page.locator("#email-error")).toHaveText(
    "Escribe un correo completo, como nombre@ejemplo.com",
  );
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAttribute("aria-describedby", "email-error");
  await expect(field).toBeFocused();
  await expect(page).toHaveURL(/\/es\/sign-in$/);
  await expectNoViolations(page, "sign-in (es)");

  await field.fill(email);
  await expect(page.locator("#email-error")).toHaveCount(0);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await expect(page.getByLabel("Código")).toBeVisible();
  await expectNoViolations(page, "verify");

  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoViolations(page, "onboarding");

  // Founder 2026-12-16: «Ajustes» is a list of seven sections in two groups.
  const settings = [
    "/es/settings",
    "/es/settings/contacts",
    "/es/settings/members",
    "/es/settings/workspace",
    "/es/settings/account",
    "/es/settings/security",
    "/es/settings/security-log",
  ];
  for (const path of settings) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/…$/)).toHaveCount(0);
    await expectNoViolations(page, path);
  }

  // The invitation page as the invitee sees it before signing in.
  const invitee = uniqueEmail("a11y-invitee");
  await page.goto("/es/settings/members");
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  await page.getByLabel("Correo", { exact: true }).fill(invitee);
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(`Invitación enviada a ${invitee}`)).toBeVisible();
  const { text } = await latestMessageTo(invitee);
  const invitePath = text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  const guest = await newPage(browser);
  await guest.goto(invitePath);
  await expect(guest.getByRole("button", { name: "Continuar" })).toBeVisible();
  await expectNoViolations(guest, "invitation");

  // English sign-in.
  const english = await newPage(browser, "en-US");
  await english.goto("/en/sign-in");
  await expect(english.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoViolations(english, "sign-in (en)");
});

/** Feature 002 screens (T125): every property screen, in the states a host sees them. */
test("property screens have no WCAG A/AA violations", async ({ browser }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("a11y-properties");
  const page = await newPage(browser);
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const settled = async (path: string) => {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/^Cargando/)).toHaveCount(0);
    await expectNoViolations(page, path);
  };

  await page.goto("/es/sign-in");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);

  // The starting options, CSV, and the confirmation step.
  for (const path of [
    "/es/properties",
    "/es/properties/new",
    "/es/properties/new/csv",
    "/es/properties/new/blank",
  ]) {
    await page.goto(path);
    await settled(path);
  }

  // A property's page, with its calendar and stay forms open.
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Colibrí");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 123", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Colibrí", exact: true })).toBeVisible();
  await settled("property");
  const propertyUrl = page.url();
  await page
    .getByRole("navigation", { name: "Secciones de la propiedad" })
    .getByRole("link", { name: "Calendario" })
    .click();
  await expect(page.getByRole("heading", { name: "Próximas estadías" })).toBeVisible();
  await page.getByRole("button", { name: "Agregar un calendario" }).click();
  await settled("calendar form");
  await page.getByRole("button", { name: "Agregar una estadía a mano" }).click();
  await page.getByLabel(/^Fecha de entrada/).fill(day(5));
  await page.getByLabel(/^Fecha de salida/).fill(day(8));
  await page.getByLabel("Cantidad de huéspedes").fill("2");
  await page.getByRole("button", { name: "Agregar estadía" }).click();
  await expect(page.getByText("Estadía agregada.")).toBeVisible();
  await settled("stays");

  // The list with a property.
  await page.goto("/es/properties");
  await expect(page.getByRole("link", { name: /Casa Colibrí/ })).toBeVisible();
  await settled("list");

  // The CSV review and the import run.
  await page.goto("/es/properties/new/csv");
  await page.getByLabel("Elegir archivo").setInputFiles({
    name: "propiedades.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      // Headers from before spec 026 still read; each row shows whether its code is ready.
      // Every row has its location (spec 028 FR-008a).
      "﻿Nombre;País;Ciudad;Calle y número;Zona horaria;Método de acceso;Código de caja;Enlace del mapa o coordenadas\r\n" +
        "Cabina Norte;CR;Sámara;Calle Ficticia 9;America/Costa_Rica;Caja de llaves;2580;9.8800, -85.5300\r\n" +
        "Cabina Sur;CR;Sámara;Calle Ficticia 11;Marte/Olimpo;;;9.8810, -85.5310\r\n",
      "utf8",
    ),
  });
  await page.getByRole("button", { name: "Revisar el archivo" }).click();
  await expect(page.getByRole("heading", { name: "Revisa el archivo" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("region", { name: "Casas por crear" })).toContainText("Lista");
  await settled("CSV review");
  await page.getByRole("button", { name: "Crear 1 propiedad" }).click();
  await expect(page.getByText("La importación terminó")).toBeVisible({ timeout: 60_000 });
  await settled("import run");

  // Removing, and the removed list.
  await page.goto(`${propertyUrl}/settings`);
  await page.getByRole("button", { name: "Eliminar propiedad" }).click();
  await expect(page.getByText(/estadía próxima/)).toBeVisible();
  await settled("removal");
  await page.getByLabel("Escribe «Casa Colibrí» para confirmar").fill("Casa Colibrí");
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Propiedades eliminadas" })).toBeVisible();
  await settled("removed list");
});

test("guide builder screens have no WCAG A/AA violations (feature 003 T123)", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("a11y-guide");
  const page = await newPage(browser);
  await page.goto("/es/sign-in");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);

  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Accesible");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 222", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Accesible", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Guía", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Casa Accesible · Guía" })).toBeVisible();
  const guide = page.url();
  await expectNoViolations(page, "guide builder");

  // The publish dialog open over the review.
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Publicar ahora" })).toBeVisible();
  await expectNoViolations(page, "publish dialog");
  // A modal: the review behind it takes no clicks until it closes.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Spec 032b: the open block, with «Agregar al bloque» and «Ayuda con IA».
  await page.getByRole("link", { name: /^Normas de la casa/ }).click();
  await page
    .getByRole("group", { name: "Agregar al bloque" })
    .getByRole("button", { name: "Texto", exact: true })
    .click();
  // V1 FD 19: the block's first text is ready to write, though its editor loads on demand.
  await expect(page.getByRole("textbox", { name: "Escribe para tus huéspedes…" })).toBeFocused();
  await expectNoViolations(page, "block editor");
  // The manual reader and the listing reader open as sheets over the builder.
  for (const [action, heading] of [
    ["Leer un manual ›", "Leer un manual"],
    ["Leer el anuncio ›", "Leer el anuncio"],
  ] as const) {
    await page.getByRole("button", { name: action }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: heading })).toBeVisible();
    await expectNoViolations(page, `${heading} sheet`);
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  for (const [suffix, heading] of [
    ["/locked-fields", "Campos protegidos"],
    ["/interview", "Entrevista"],
    ["/translations", "Traducciones"],
    ["/versions", "Versiones publicadas"],
    ["/preview", "Casa Accesible · Vista previa"],
  ] as const) {
    await page.goto(`${guide}${suffix}`);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expectNoViolations(page, suffix);
  }
  // Spec 032c US3: the guest page in the preview, with the stay's days and masked codes.
  await page.goto(`${guide}/preview?view=stay`);
  await expect(
    page
      .frameLocator('iframe[title="Vista previa de la guía"]')
      .locator("details.arrival [data-checkin-summary]"),
  ).toContainText("→");
  await expectNoViolations(page, "the guest page in the preview");
  // Spec 032b: the uploads page is gone; an old link opens the builder.
  await page.goto(`${guide}/uploads`);
  await expect(page.getByRole("heading", { name: "Casa Accesible · Guía" })).toBeVisible();
});

test("guest guide and Share screens have no WCAG A/AA violations (feature 004 T067)", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { addStay, propertyLink, publishGuide, signIn } = await import("../helpers/guest");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-guest"));
  const guide = await publishGuide(host);
  const stay = await addStay(host, guide, 0);
  await host.request.patch(`${guide.base}/share/settings`, {
    data: { requireConfirmationCode: true },
  });

  await host.goto(`/es/properties/${guide.propertyId}/share`);
  await expect(host.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    host.getByRole("button", { name: /^Mensaje de estadía, / }),
  ).toBeVisible();
  await expectNoViolations(host, "share screen");
  await host.getByRole("button", { name: /^Mensaje de estadía, / }).click();
  await expect(host.locator(".stay-message").getByLabel("Idioma del mensaje")).toBeFocused();
  await expectNoViolations(host, "share screen with a stay's message open");
  // Spec 040 Part I: the TV page as a TV first opens it (the poster gave way to it).
  const tv = await host.request.post(`${guide.base}/share/tv/link`, { data: {} });
  expect(tv.status(), await tv.text()).toBe(200);
  await host.goto(((await tv.json()) as { url: string }).url);
  await expect(host.getByRole("button", { name: "Usar este televisor" })).toBeVisible();
  await expectNoViolations(host, "TV page");

  const copied = await host.request.post(`${guide.base}/share/stays/${stay.id}/link`, { data: {} });
  const { url } = (await copied.json()) as { url: string };
  const houseLink = await propertyLink(host, guide);
  for (const locale of ["es-CR", "en-US"]) {
    const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const guest = await context.newPage();
    // Spec 040 FR-H05, FR-H03: the house link alone, and while it looks for a booking's code.
    await guest.goto(houseLink);
    await expect(guest.locator("[data-house-notice]")).toBeVisible();
    await expectNoViolations(guest, `house link (${locale})`);
    await guest.goto(`${houseLink}?r=HM2A4B6C8D`);
    await expect(guest.locator("#reservation")).toBeVisible();
    await expect(guest.locator("[data-house-notice]")).toBeHidden();
    await expectNoViolations(guest, `house link looking for a booking (${locale})`);
    await guest.goto(url);
    await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/(es|en)$/);
    await expect(guest.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoViolations(guest, `guest home (${locale})`);
    // Spec 026: the home lists the blocks as tiles; the arrival block holds a locked field.
    await guest
      .locator(".tiles a.tile")
      .filter({ hasText: /Bienvenida|Welcome/ })
      .first()
      .click();
    await expect(guest.locator(".locked-show").first()).toBeVisible();
    await expectNoViolations(guest, `arrival with a locked field (${locale})`);
    await guest.locator(".locked-show").first().click();
    await expect(guest.getByRole("dialog")).toBeVisible();
    await expectNoViolations(guest, `confirmation form (${locale})`);
    await guest.goto(guest.url().replace(/\/[0-9a-f-]{36}$/, "/emergency"));
    await expectNoViolations(guest, `emergency (${locale})`);
    await guest.goto(`${new URL(url).origin}/g/abcdefghijklmnopqrstuvwxyz/en`);
    await expectNoViolations(guest, `unavailable (${locale})`);
    await context.close();
  }
});

test("guide chat and the property's summary have no WCAG A/AA violations (feature 005 T046)", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { openChat, guestLink, publishGuide, sendChatMessage, signIn } =
    await import("../helpers/guest");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-chat"));
  const guide = await publishGuide(host);
  const link = await guestLink(host, guide);

  for (const locale of ["es-CR", "en-US"]) {
    const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const guest = await context.newPage();
    await guest.goto(link);
    await openChat(guest);
    await expectNoViolations(guest, `chat intro (${locale})`);
    await sendChatMessage(
      guest,
      locale === "es-CR" ? "Hay humo en la cocina" : "How do I open the lockbox?",
    );
    await expect(guest.getByRole("dialog").locator(".chat-msg-assistant").last()).toBeVisible({
      timeout: 15_000,
    });
    await expectNoViolations(guest, `chat with replies (${locale})`);
    await context.close();
  }

  await host.goto(`/es/properties/${guide.propertyId}`);
  await expect(host.getByRole("heading", { name: /^Tu guía está publicada, pero/ })).toBeVisible();
  await expectNoViolations(host, "property summary with the guide's notice");
});

test("assistant settings screens have no WCAG A/AA violations (feature 007 T047)", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { publishGuide, signIn } = await import("../helpers/guest");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-settings"));
  const guide = await publishGuide(host);

  await host.goto("/es/settings/assistant");
  await expect(host.getByRole("heading", { name: "Asistente", level: 1 })).toBeVisible();
  await expectNoViolations(host, "«Asistente»");
  await host.goto("/es/settings/contacts");
  await host.getByRole("combobox", { name: "A quién avisar" }).selectOption({ label: "Algunas personas" });
  await expect(host.getByRole("group", { name: "Solo a estas personas" })).toBeVisible();
  await expectNoViolations(host, "«Contactos y avisos» with the people to choose");

  // Spec 032b: the test chat sits beside the preview; on a phone it opens as a sheet.
  await host.goto(`/en/properties/${guide.propertyId}/guide/preview`);
  await expect(
    host.getByRole("heading", { name: "Casa Colibrí · Preview", level: 1 }),
  ).toBeVisible();
  await host.getByRole("button", { name: "Test the chat" }).click();
  const chat = host.getByRole("dialog");
  await chat.getByLabel("Write a test question").fill("How do I open the lockbox?");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.locator(".bubble-answer").last()).toContainText("lockbox", {
    timeout: 20_000,
  });
  await expectNoViolations(host, "preview with a test chat reply");
});

test("the alerts row has no WCAG A/AA violations and removed screens redirect (feature 006 T039)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { signIn } = await import("../helpers/guest");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-alerts"));

  // Spec 025 removed these screens (FR-012): old links open Inicio since spec 032a.
  for (const [path, target] of [
    ["/es/inbox", /\/es\/home$/],
    ["/es/inbox/copilot", /\/es\/home$/],
    ["/en/inbox", /\/en\/home$/],
  ] as const) {
    await host.goto(path);
    await expect(host).toHaveURL(target);
  }

  await host.goto("/es/settings/account");
  await expect(host.getByText("Alertas en este dispositivo", { exact: true })).toBeVisible();
  await expect(host.getByText("Comprobando…")).toHaveCount(0);
  await expectNoViolations(host, "«Mi cuenta» with the alerts");
});

test("Extras, extra detail with requests, the catalog, and Requests have no WCAG A/AA violations (feature 008 T027)", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { addStay, publishGuide, signIn } = await import("../helpers/guest");
  const {
    addExtra,
    costaRicaDay,
    enableRequestChannels,
    openRequestSheet,
    requestByWhatsApp,
    stayLinkFor,
  } = await import("../helpers/extras");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-extras"));
  const guide = await publishGuide(host);
  await enableRequestChannels(host, guide);
  const stay = await addStay(host, guide, 0, 4);
  const pickup = await addExtra(host, guide, {
    name: { es: "Recogida en el aeropuerto", en: "Airport pickup" },
    price: 85,
    leadTimeHours: 24,
    needsDate: true,
    needsTime: true,
  });
  await addExtra(host, guide, { name: { es: "Canasta de bienvenida" }, price: 0 });
  const stayLink = await stayLinkFor(host, guide, stay.id);

  for (const locale of ["es-CR", "en-US"]) {
    const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const guest = await context.newPage();
    await guest.goto(stayLink);
    await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/(es|en)$/);
    await guest.locator('a.row[href$="/extras"]').click();
    await expect(guest.locator(".extra").first()).toBeVisible();
    await expectNoViolations(guest, `Extras (${locale})`);
    await guest.goto(`${guest.url()}/${pickup.id}`);
    await expect(guest.locator(".extra-request button.button-primary")).toBeVisible();
    if (locale === "es-CR") {
      // Spec 026: the request sheet with a rule error showing, then a request in the list.
      const sheet = await openRequestSheet(guest, { date: costaRicaDay(0), time: "08:00" });
      await sheet.getByRole("button", { name: "Pedir por WhatsApp" }).click();
      await expect(guest.locator("[data-request-error]")).not.toBeEmpty();
      await expectNoViolations(guest, "request sheet with an error");
      await sheet.getByRole("button", { name: "Cerrar" }).click();
      await requestByWhatsApp(guest, { date: costaRicaDay(2), time: "14:30" });
      await expect(guest.locator("[data-extra-requests] li").first()).toBeVisible();
    }
    await expectNoViolations(guest, `extra detail (${locale})`);
    await context.close();
  }

  await host.goto(`/es/properties/${guide.propertyId}/extras`);
  await expect(host.locator(".extra-card").first()).toBeVisible();
  await expectNoViolations(host, "extras catalog");
  // Spec 039: the extra's own page, sent empty.
  await host.getByRole("link", { name: "Nuevo extra" }).click();
  await host.getByRole("button", { name: "Guardar" }).click();
  await expect(host.locator(".field-error").first()).toBeVisible();
  await expectNoViolations(host, "extra form with errors");
  await host.goto("/en/extras");
  await expect(host.locator(".request-row").first()).toBeVisible();
  await expect(host.getByText(/^Requests reach you /)).toBeVisible();
  await host.locator(".request-row").first().getByRole("button", { name: "Decline" }).click();
  await expectNoViolations(host, "Requests with the reason form");
  await host.goto("/en/extras/history");
  await expect(host.getByRole("heading", { name: "Extras", level: 1 })).toBeVisible();
  await expectNoViolations(host, "Extras history");
});

test("Analytics for a property and the workspace have no WCAG A/AA violations (feature 010 T023)", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { openChat, guestLink, publishGuide, sendChatMessage, signIn } =
    await import("../helpers/guest");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-analytics"));
  const guide = await publishGuide(host);
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(await guestLink(host, guide));
  await openChat(guest);
  await sendChatMessage(guest, "¿Venden helados de mango?");
  await expect(guest.getByRole("dialog").locator(".chat-msg-assistant").last()).toBeVisible({
    timeout: 15_000,
  });
  await context.close();

  await host.goto(`/es/analytics?propertyId=${guide.propertyId}`);
  await expect(
    host
      .locator(".stat-tile")
      .filter({ hasText: "Preguntas respondidas" })
      .getByRole("link", { name: "1 sin respuesta" }),
  ).toBeVisible();
  await expectNoViolations(host, "a house's analytics");
  await host.goto("/es/questions");
  await expect(host.locator(".question-card").first()).toBeVisible();
  await expectNoViolations(host, "Preguntas");
  await host.goto("/en/analytics?period=7");
  await expect(host.getByRole("heading", { name: "Opens per day", level: 2 })).toBeVisible();
  await expectNoViolations(host, "workspace analytics");
});

test("the Plan card and the AI usage banner have no WCAG A/AA violations (feature 011 T023, spec 034a)", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { openChat, guestLink, publishGuide, sendChatMessage, signIn } =
    await import("../helpers/guest");
  const { setPlans, workspaceIdOf } = await import("../helpers/db");
  const host = await newPage(browser);
  await signIn(host, uniqueEmail("a11y-plan"));
  const guide = await publishGuide(host);
  setPlans(await workspaceIdOf(host), { houses: "pro", extra: "pro", aiReplies: 1 });
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(await guestLink(host, guide));
  await openChat(guest);
  await sendChatMessage(guest, "¿Cómo abro la caja de llaves?");
  await expect(guest.getByRole("dialog").locator(".chat-msg-assistant").last()).toBeVisible({
    timeout: 15_000,
  });
  await context.close();

  // Spec 034a: H14 and H3 on a phone and on a desktop.
  for (const [locale, width] of [
    ["es", 390],
    ["en", 1280],
  ] as const) {
    await host.setViewportSize({ width, height: 844 });
    await host.goto(`/${locale}/settings/plan`);
    await expect(host.locator(".plan-figure")).toHaveCount(3);
    await expect(host.locator(".plan-banner")).toBeVisible();
    for (const row of await host.locator("button.setting-more").all()) await row.click();
    await expectNoViolations(host, `Plan, its details open, with the banner (${locale}, ${width} px)`);
    await host.goto(`/${locale}/properties`);
    await expect(host.locator(".plan-summary-card")).toBeVisible();
    await expectNoViolations(host, `the houses with their plans (${locale}, ${width} px)`);
  }
});
