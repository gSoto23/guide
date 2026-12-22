import { expect, test } from "@playwright/test";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import {
  addExtra,
  costaRicaDay,
  enableRequestChannels,
  requestByWhatsApp,
  stayLinkFor,
} from "../helpers/extras";
import { waitForSubject } from "../helpers/mailpit";

/**
 * Feature 008 US3 (quickstart 3, T016), with spec 026's wording: the contacts get an email for each
 * new request; in Requests the owner approves the pickup and declines the cleaning with a reason;
 * the guest sees Aprobado and Rechazado with the reason. Fictional data.
 */
test("quickstart 3: hosts answer requests", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const email = uniqueEmail("extras-us3");
  await signIn(page, email);
  const guide = await publishGuide(page);
  await enableRequestChannels(page, guide, { whatsapp: true });
  const stay = await addStay(page, guide, 0, 4);
  const pickup = await addExtra(page, guide, {
    name: { es: "Recogida en el aeropuerto" },
    price: 85,
    needsDate: true,
  });
  const cleaning = await addExtra(page, guide, { name: { es: "Limpieza adicional" }, price: 30, needsDate: true });
  const stayLink = await stayLinkFor(page, guide, stay.id);

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  const home = guest.url();
  for (const extra of [pickup, cleaning]) {
    await guest.goto(`${home}/extras/${extra.id}`);
    await requestByWhatsApp(guest, { date: costaRicaDay(2) });
  }

  // The per-minute job alerts the contacts by email, without the guest's text.
  await waitForSubject(email, "Nueva solicitud en Casa Colibrí: Recogida en el aeropuerto", 120_000);

  // Spec 032a: requests live in Extras › Pedidos, waiting ones first under «Por aprobar».
  await page.goto("/es/extras");
  await expect(page.getByRole("heading", { name: "Extras", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por aprobar", exact: true })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Secciones de Extras" });
  await expect(tabs.getByRole("link", { name: /^Pedidos.*2 por aprobar$/ })).toBeVisible();
  const pickupRow = page.locator(".request-row").filter({ hasText: "Recogida en el aeropuerto" });
  await expect(pickupRow.locator(".request-when")).not.toHaveText("Sin fecha");
  await expect(pickupRow).toContainText("Vence ");
  // On a phone «Vence» sits under the title, not beside it (staging V2a note 4).
  const title = await pickupRow.getByRole("heading").boundingBox();
  const due = await pickupRow.locator(".request-side .badge").boundingBox();
  expect(due!.y).toBeGreaterThanOrEqual(title!.y + title!.height - 1);
  const cleaningRow = page.locator(".request-row").filter({ hasText: "Limpieza adicional" });
  await pickupRow.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByText(/^Aprobado\. El huésped lo ve en la guía/)).toBeVisible();
  await expect(pickupRow).toHaveCount(0);
  // Spec 039: approved, it waits under «Ya aprobados, por cumplir» until its day.
  await expect(
    page.locator(".upcoming-row").filter({ hasText: "Recogida en el aeropuerto" }),
  ).toBeVisible();
  // The answered row is gone: the keyboard goes on from the one now in its place.
  await expect(cleaningRow.getByRole("heading")).toBeFocused();
  const decline = cleaningRow.getByRole("button", { name: "Rechazar" });
  await decline.click();
  await expect(decline).toHaveAttribute("aria-expanded", "true");
  await cleaningRow.getByRole("button", { name: "Volver" }).click();
  await expect(decline).toBeFocused();
  await decline.click();
  await cleaningRow.getByLabel("Sin cupo").check();
  await cleaningRow.getByLabel("Mensaje para el huésped (opcional)").fill("Esa semana no tenemos personal.");
  await cleaningRow.getByRole("button", { name: "Enviar rechazo" }).click();
  await expect(page.getByText(/^Rechazado\. El huésped ve el motivo/)).toBeVisible();
  await expect(page.getByText("No hay pedidos por aprobar.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por aprobar", exact: true })).toBeFocused();
  await expect(tabs.getByRole("link", { name: "Pedidos", exact: true })).toBeVisible();
  await expect(page.locator(".requests-month")).toContainText(
    /Aprobado\s*USD\s85.*Pedidos aprobados\s*1.*Rechazados\s*1/,
  );

  // Spec 039: «Historial» lists both, the latest request first; on a phone only what wasn't
  // approved names its answer.
  await tabs.getByRole("link", { name: "Historial" }).click();
  await expect(page).toHaveURL(/\/es\/extras\/history$/);
  const history = page.locator(".extras-history-list > li");
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText("Limpieza adicional");
  await expect(history.first()).toContainText("Rechazado");
  await expect(history.nth(1)).toContainText("Recogida en el aeropuerto");
  await expect(history.nth(1).locator("s")).toHaveCount(0);

  await guest.goto(`${home}/extras/${pickup.id}`);
  await expect(
    guest.locator("[data-extra-requests]").getByText("Aprobado", { exact: true }),
  ).toBeVisible();
  await guest.goto(`${home}/extras/${cleaning.id}`);
  const declined = guest.locator("[data-extra-requests]");
  await expect(declined.getByText("Rechazado", { exact: true })).toBeVisible();
  await expect(declined.getByText(/Ya no hay cupo\. Esa semana no tenemos personal\./)).toBeVisible();
  await expect(declined.getByText("No se cobró nada.")).toBeVisible();
  await context.close();
});
