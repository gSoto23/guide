import { expect, test, type Page } from "@playwright/test";
import { fillCostaRicaAddress } from "../helpers/address";
import { runSql } from "../helpers/db";
import { countSubject, waitForSubject } from "../helpers/mailpit";
import { drawnPhoto } from "../helpers/photo";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US2 to US4 (T027, quickstart 3 to 5; spec 039 drawings 02, 03 and 12): a business with
 * every field, the pin from «Usar enlace» (the no-key path), the table's chips and search at
 * 1280 px, the business's page, and both as cards and a page at 375 px; a photo through the real upload pipeline; an offer and a new version with the host
 * commission at 2,5 % (the passkey asked again after 10 minutes); an access added, changed and
 * removed; then «Mandar aviso» with its reason and date, «Sacar de la red» with the passkey once
 * the last one is older than 10 minutes, and «Volver a activar». The business pages hold the pin
 * picker, so they open with a document load and their own headers (spec 026 research R10).
 * Fictional business and emails only.
 */
const DAY_MONTH = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  timeZone: "America/Costa_Rica",
});

/** A status change from the business's «…» menu (spec 039, drawing 03), then its dialog. */
async function changeStatus(
  page: Page,
  name: string,
  action: string,
  reason: string | null,
  passkey = false,
) {
  await page.getByRole("button", { name: `Más acciones de ${name}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
  const dialog = page.getByRole("dialog");
  if (reason) await dialog.getByLabel("Motivo").fill(reason);
  await dialog.getByRole("button", { name: action }).click();
  if (passkey) await page.getByRole("button", { name: "Usar mi passkey" }).click();
}

/** Moves the staff member's last passkey confirmation 11 minutes back (A-03, US2-9). */
function agePasskey(email: string) {
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '11 minutes'
      WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower($1))`,
    [email],
  );
}

/** Waits for the document load of a business page and returns its response headers. */
function documentHeaders(page: Page, path: RegExp) {
  return page
    .waitForResponse(
      (response) =>
        path.test(new URL(response.url()).pathname) &&
        response.request().resourceType() === "document",
    )
    .then((response) => response.headers());
}

test("staff create a business, add its photo, offer and accesses, and change its status", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const tag = Date.now().toString(36);
  const name = `Soda La Ceiba ${tag}`;
  const owner = `duena-${tag}@example.com`;
  const email = await signInAsStaff(page, "admin-businesses");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/businesses");

  // «Nuevo comercio» is a document load: the picker's own Permissions-Policy applies.
  const newHeaders = documentHeaders(page, /^\/es\/admin\/businesses\/new$/);
  await page.getByRole("link", { name: "Nuevo comercio" }).click();
  expect((await newHeaders)["permissions-policy"]).toContain("geolocation=(self)");
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByRole("combobox", { name: "Categoría" }).selectOption("food");
  // Spec 028 FR-007: no zone field; the zone follows the pin.
  await expect(page.getByRole("combobox", { name: "Zona" })).toHaveCount(0);
  await expect(page.locator("#business-zone")).toHaveText("Zona: Sin zona");
  await fillCostaRicaAddress(page, "100 m sur del parque central", "La Fortuna");
  await page.getByLabel("O pega un enlace de Google Maps o Waze").fill("10.4678, -84.6427");
  await page.getByRole("button", { name: "Usar enlace" }).click();
  await expect(page.getByText("Pin en 10.467800, -84.642700")).toBeVisible();
  await expect(page.locator("#business-zone")).toHaveText("Zona: La Fortuna");
  await page.getByRole("button", { name: "Agregar horario" }).first().click();
  await page.getByLabel("Lunes, horario 1: abre").fill("08:00");
  await page.getByLabel("Lunes, horario 1: cierra").fill("17:00");
  await page.getByLabel("Instagram", { exact: true }).fill("https://instagram.com/sodalaceiba");
  await page.getByLabel("Recibe reservas por WhatsApp").check();
  await page.getByLabel("Número de WhatsApp").fill("+506 8888 7777");
  await page.getByLabel("Pide la hora").check();
  await page.getByLabel("Pide cuántas personas").check();
  await expectNoViolations(page, "new business form");
  await page.getByRole("button", { name: "Crear comercio" }).click();

  await expect(page).toHaveURL(/\/es\/admin\/businesses\/[0-9a-f-]{36}$/);
  const detail = page.locator(".business-detail");
  const header = detail.locator(".business-detail-header");
  await expect(detail.getByRole("heading", { level: 1, name })).toBeVisible();
  // Spec 039: active but without an offer or a photo reads «Incompleto», with what is missing.
  await expect(header).toContainText("Incompleto");
  await expect(detail.getByText("Falta la oferta y una foto")).toBeVisible();
  // Drawing 03: the offer comes first, and the week fits on one line.
  await expect(detail.getByRole("heading", { level: 2 }).first()).toHaveText("Oferta");
  await expect(detail.getByText("Lun 08:00–17:00 · Mar–Dom cerrado")).toBeVisible();
  // Spec 030 R4: this month's confirmed bookings with no purchase (counted in the API tests).
  await expect(detail.locator("[data-bookings-without-purchase]")).toHaveText(
    "Ninguna reserva confirmada sin compra este mes.",
  );
  await expect(detail.getByRole("heading", { name: "Quién entra al panel" })).toBeVisible();
  await expectNoViolations(page, "business detail at 1280 px");

  // «‹ Comercios» goes back to the table; opening a business is a document load again.
  await detail.getByRole("link", { name: "Comercios" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Comercios" })).toBeVisible();
  const table = page.locator(".business-table");
  await expect(table.getByText(name)).toBeVisible();
  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await expect(table.getByText(name)).toHaveCount(0);
  await page.getByRole("button", { name: /^Incompletos \d+$/ }).click();
  await expect(table.locator("tr", { hasText: name })).toContainText(
    "Falta la oferta y una foto",
  );
  await page.getByRole("searchbox", { name: "Buscar comercio" }).fill(`ceiba ${tag}`);
  await expect(table.getByText(name)).toBeVisible();
  await expectNoViolations(page, "businesses table at 1280 px");
  const openHeaders = documentHeaders(page, /^\/es\/admin\/businesses\/[0-9a-f-]{36}$/);
  await table.getByRole("link", { name }).click();
  expect((await openHeaders)["permissions-policy"]).toContain("geolocation=(self)");
  await expect(detail.getByRole("heading", { level: 1, name })).toBeVisible();

  // A photo through the real pipeline: uploaded, scanned and cleaned (US2, research R11).
  await detail.getByRole("button", { name: "Agregar o quitar" }).click();
  await detail
    .locator(".photo-manager input[type=file]")
    .setInputFiles({ name: "soda.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(page) });
  await expect(detail.locator(".photo-grid img")).toHaveCount(1, { timeout: 240_000 });
  await expect(detail.getByRole("heading", { name: "Fotos 1 de 6" })).toBeVisible();
  await detail.getByRole("button", { name: "Listo" }).click();

  // An offer, then a new version with the host commission at 2,5 % (US3).
  await detail.getByRole("button", { name: "Agregar oferta" }).click();
  await detail.getByLabel("Descuento al huésped").fill("10");
  await detail.getByLabel("Comisión de Guidesk").fill("3");
  await detail.getByLabel("Parte del anfitrión").fill("2");
  await expect(detail.locator("form .offer-pays")).toHaveText(/El comercio paga 5\s?%/);
  await detail.getByLabel("Condición en español").fill("En consumo de comida");
  await detail.getByRole("button", { name: "Guardar oferta" }).click();
  await expect(detail.getByText("Oferta guardada. La versión nueva ya está vigente.")).toBeVisible();
  const current = detail.locator(".offer-tiles + .offer-pays");
  await expect(current).toHaveText(/^El comercio paga 5\s?% de cada compra\. Vigente desde el /);
  await detail.getByRole("button", { name: "Cambiar oferta" }).click();
  await detail.getByLabel("Parte del anfitrión").fill("2,5");
  await expect(detail.locator("form .offer-pays")).toHaveText(/El comercio paga 5,5\s?%/);
  // A commission change asks for the passkey again after 10 minutes (A-03), then saves.
  agePasskey(email);
  await detail.getByRole("button", { name: "Guardar oferta" }).click();
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(current).toHaveText(/^El comercio paga 5,5\s?% de cada compra/);
  await expect(detail.getByText("Versiones anteriores (1)")).toBeVisible();
  await expect(header).toContainText("Activo");
  await expect(detail.getByText("Falta la oferta y una foto")).toHaveCount(0);

  // An access as Dueño, changed to Caja in its «…», then removed (US4). Adding it emails the
  // address the way in, and «Reenviar correo» sends it again while pending (spec 045 US4).
  await detail.getByRole("button", { name: "Agregar persona" }).click();
  await detail.getByLabel("Correo").fill(owner);
  await detail.getByRole("radio", { name: /Dueño/ }).check();
  await detail.getByRole("button", { name: "Agregar acceso" }).click();
  await expect(
    detail.getByText(`Acceso agregado. Le enviamos un correo a ${owner}.`, { exact: true }),
  ).toBeVisible();
  const subject = `Ya puedes entrar al panel de ${name}`;
  await waitForSubject(owner, subject);
  await expect(detail.locator(".access-help")).toHaveText(
    "Les enviamos un correo para entrar, con Google o con un código. Sin contraseña.",
  );
  const accessRow = detail.locator(".access-row", { hasText: owner });
  await expect(accessRow).toContainText("Dueño · ve todo el panel");
  await expect(accessRow).toContainText("Pendiente");
  // FR-110: the address on one line, whole on hover; «Pendiente» under it, never beside it.
  const address = accessRow.locator(".access-email");
  await expect(address).toHaveAttribute("title", owner);
  const lines = await address.evaluate((element) => {
    const style = getComputedStyle(element);
    return element.getBoundingClientRect().height / Number.parseFloat(style.lineHeight);
  });
  expect(lines, "the access's address").toBeLessThan(1.5);
  const [addressBox, stateBox] = [
    (await address.boundingBox())!,
    (await accessRow.getByText("Pendiente").boundingBox())!,
  ];
  expect(stateBox.y).toBeGreaterThanOrEqual(addressBox.y + addressBox.height - 0.5);
  await detail.getByRole("button", { name: `Más acciones de ${owner}` }).click();
  await expect(page.getByRole("menuitem").first()).toHaveText("Reenviar correo");
  await page.getByRole("menuitem", { name: "Reenviar correo" }).click();
  await expect(detail.getByText(`Le enviamos el correo de nuevo a ${owner}.`)).toBeVisible();
  await expect.poll(() => countSubject(owner, subject), { timeout: 20_000 }).toBe(2);
  await detail.getByRole("button", { name: `Más acciones de ${owner}` }).click();
  await page.getByRole("menuitem", { name: "Cambiar a Caja" }).click();
  await expect(detail.getByText(`Rol de ${owner} cambiado.`)).toBeVisible();
  await expect(accessRow).toContainText("Caja · registra compras");
  await detail.getByRole("button", { name: `Más acciones de ${owner}` }).click();
  await page.getByRole("menuitem", { name: "Quitar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Quitar acceso" }).click();
  await expect(detail.getByText(`Acceso de ${owner} quitado.`)).toBeVisible();
  await expect(detail.locator(".access-list")).not.toContainText(owner);

  // «Mandar aviso»: the reason shows, and the history keeps it with the date (US2-8).
  await changeStatus(page, name, "Mandar aviso", "Cambió el horario sin avisar");
  await expect(header).toContainText("Con aviso");
  await expect(detail.getByText("Aviso: Cambió el horario sin avisar", { exact: true })).toBeVisible();
  const warned = detail.locator(".history-list li").first();
  await expect(warned).toContainText("Mandó un aviso: Cambió el horario sin avisar");
  await expect(warned).toContainText(DAY_MONTH.format(new Date()).replace(".", ""));

  // «Sacar de la red» asks for the passkey once the last one is older than 10 minutes (US2-9).
  agePasskey(email);
  await changeStatus(page, name, "Sacar de la red", "Cerró el local", true);
  await expect(header).toContainText("Fuera de la red");
  await detail.getByRole("link", { name: "Comercios" }).click();
  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await table.getByRole("link", { name }).click();
  await changeStatus(page, name, "Volver a activar", null);
  await expect(header).toContainText("Activo");

  // On a phone: the business with its way back, then the list as cards with «Nuevo».
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(detail.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectNoViolations(page, "business detail at 375 px");
  await detail.getByRole("link", { name: "Comercios" }).click();
  await expect(page.getByRole("link", { name: "Nuevo", exact: true })).toBeVisible();
  await expect(page.locator(".business-cards").getByRole("link", { name })).toBeVisible();
  await expect(table).toBeHidden();
  await expectNoViolations(page, "businesses at 375 px");
});
