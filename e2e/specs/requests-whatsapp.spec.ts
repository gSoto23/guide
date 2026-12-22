import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { addExtra, costaRicaDay, HOST_WHATSAPP, requestByWhatsApp, stayLinkFor } from "../helpers/extras";

/**
 * Spec 026 US3 (T055, quickstart 7 and 8): the host turns WhatsApp on in «Contactos y
 * avisos» of Ajustes, and Extras says where requests arrive; a guest in a stay asks for an extra, the request is saved as Pendiente and wa.me opens
 * with the prefilled text; the host rejects it with a reason and the guest sees Rechazado and the
 * reason. All data is fictional.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

test("requests by WhatsApp: Pendiente, wa.me, Rechazado with the reason", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("requests-wa"));
  const guide = await publishGuide(page);
  const stay = await addStay(page, guide, 0, 4);
  await addExtra(page, guide, {
    name: { es: "Cena privada", en: "Private dinner" },
    price: 60,
    needsDate: true,
    needsTime: true,
  });
  const stayLink = await stayLinkFor(page, guide, stay.id);

  // The host turns WhatsApp on; without a number the switch asks for it, and saving turns it on.
  await page.goto("/es/settings/contacts");
  const card = page.getByRole("region", { name: "Contactos y avisos", exact: true });
  const whatsapp = card.getByRole("switch", { name: "Pedidos por WhatsApp" });
  await whatsapp.click();
  await expect(card.getByLabel("Número de WhatsApp")).toBeFocused();
  await expect(whatsapp).not.toBeChecked();
  await card.getByLabel("Número de WhatsApp").fill("8888 7777");
  await card.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(card.getByText("Guardado.")).toBeVisible();
  await expect(whatsapp).toBeChecked();
  await expect(card.getByText("+506 8888 7777")).toBeVisible();
  await page.goto("/es/extras");
  // Spec 039: the footer names the channels; their numbers stay in Ajustes.
  await expect(page.getByText("Los pedidos te llegan por WhatsApp.")).toBeVisible();
  await expectNoViolations(page, "Requests with their channel");

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await guest.goto(`${guest.url()}/extras`);
  await guest.getByRole("link", { name: "Pedir", exact: true }).click();
  // «Pedir» on the list opens the extra's sheet directly; only WhatsApp is offered.
  const sheet = guest.getByRole("dialog", { name: "Pedir este servicio" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Pedir por correo" })).toHaveCount(0);
  await expectNoViolations(guest, "request sheet");
  await sheet.getByRole("button", { name: "Cerrar" }).click();

  const text = await requestByWhatsApp(guest, {
    date: costaRicaDay(1),
    time: "19:30",
    note: "Sin mariscos, por favor",
  });
  expect(text).toContain("Casa Colibrí");
  expect(text).toContain("Cena privada");
  expect(text).toContain("19:30");
  expect(text).toContain("Sin mariscos, por favor");
  expect(text).not.toMatch(/\/s\/|846251/);
  const requests = guest.locator("[data-extra-requests]");
  await expect(requests.getByText("Pendiente", { exact: true })).toBeVisible();
  // V1 FD 9: the list of extras comes first and links down to what is pending.
  await guest.goto(guest.url().replace(/\/extras\/.*$/, "/extras"));
  const pendingLink = guest.getByRole("link", { name: "1 pedido pendiente" });
  await expect(pendingLink).toHaveAttribute("href", "#extra-requests-title");
  await expectNoViolations(guest, "extras with a pending request");
  await expect(requests.getByRole("link", { name: "Abrir WhatsApp de nuevo" })).toHaveAttribute(
    "href",
    new RegExp(`^https://wa\\.me/${HOST_WHATSAPP}\\?text=`),
  );

  // The host sees it as Pendiente, sent by WhatsApp, and rejects it with a reason.
  await page.goto("/es/extras");
  const row = page.locator(".request-row").filter({ hasText: "Cena privada" });
  await expect(row).toContainText("7:30 p. m.");
  await expect(row).toContainText("«Sin mariscos, por favor");
  // Only WhatsApp is on, so the row doesn't repeat it.
  await expect(row).not.toContainText("WhatsApp");
  await row.getByRole("button", { name: "Rechazar" }).click();
  await row.getByLabel("Otro").check();
  await row.getByRole("button", { name: "Enviar rechazo" }).click();
  await expect(row.getByLabel(/obligatorio con «Otro»/)).toBeFocused();
  await row.getByLabel(/obligatorio con «Otro»/).fill("Esa noche el chef no está.");
  await row.getByRole("button", { name: "Enviar rechazo" }).click();
  await expect(page.getByText(/^Rechazado\. El huésped ve el motivo/)).toBeVisible();
  // Spec 032a: a decided request leaves «Por aprobar» for «Historial» (its own page, spec 039).
  await expect(row).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Secciones de Extras" })
    .getByRole("link", { name: "Historial" })
    .click();
  await expect(page.locator(".history-month").filter({ hasText: "Cena privada" })).toContainText(
    "Rechazado",
  );

  await guest.reload();
  await expect(requests.getByText("Rechazado", { exact: true })).toBeVisible();
  await expect(requests.getByText("Otro motivo. Esa noche el chef no está.")).toBeVisible();
  await expect(requests.getByRole("link", { name: "Abrir WhatsApp de nuevo" })).toHaveCount(0);
  await expectNoViolations(guest, "extra page with a declined request");
  await context.close();
});
