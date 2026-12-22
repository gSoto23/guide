import { expect, test, type Page } from "@playwright/test";
import { fillCostaRicaAddress, placePin } from "../helpers/address";
import { addMember } from "../helpers/benefits";
import { runSql, workspaceIdOf } from "../helpers/db";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { waitForSubject } from "../helpers/mailpit";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Card billing (spec 034b, T029) with the simulated gateway: the owner saves a card on the
 * gateway's page, moves a house to Pro, creates a Business house and removes the card; an admin only
 * reads; the owner buys reply packs (spec 039); a month that could not be charged shows on every
 * page until staff try it again from A7 and the gateway confirms it. Fictional data and test cards.
 */
async function expectAccessible(page: Page, screen: string): Promise<void> {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectNoViolations(page, `${screen} at ${width} px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

/** «Agregar tarjeta» or «Cambiar», and a choice on the gateway's page. */
async function chooseCard(page: Page, button: string, choice: RegExp): Promise<void> {
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Pasarela de prueba" })).toBeVisible();
  await page.getByRole("link", { name: choice }).click();
  // The result leaves the address as soon as the page has read it.
  await expect(page).toHaveURL(/\/es\/settings\/plan$/);
}

async function pickPlan(page: Page, house: string, plan: "Free" | "Pro" | "Business") {
  await page.getByLabel(`Plan de ${house}`).selectOption({ label: plan });
  const dialog = page.getByRole("dialog", { name: `¿Pasar ${house} a ${plan}?` });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("the owner saves a card, picks each house's plan and removes the card", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("billing-owner"));
  const workspaceId = await workspaceIdOf(page);
  const house = "Casa Cobro";
  await publishGuide(page, { name: house });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/settings/plan");
  await expect(page.getByText("Sin tarjeta", { exact: true })).toBeVisible();

  // Pro asks for a card first, and nothing changes.
  await page.getByLabel(`Plan de ${house}`).selectOption({ label: "Pro" });
  await expect(page.getByText("Agrega una tarjeta para usar Pro o Business.")).toBeVisible();
  await expect(page.getByLabel(`Plan de ${house}`)).toHaveValue("free");
  await expectAccessible(page, "Plan without a card");

  // The card is chosen on the gateway's page; leaving it saves nothing.
  await page.getByRole("button", { name: "Agregar tarjeta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Pasarela de prueba" })).toBeVisible();
  await expectNoViolations(page, "the simulated gateway");
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page.getByText("No pudimos guardar la tarjeta. Inténtalo de nuevo.")).toBeVisible();
  await chooseCard(page, "Agregar tarjeta", /aprueba el cobro/);
  await expect(page.getByText("Tarjeta guardada.")).toBeVisible();
  await expect(page.getByText(/^Visa •••• \d{4}$/)).toBeVisible();

  // The price comes before the change; the pilot charges nothing yet.
  const toPro = await pickPlan(page, house, "Pro");
  await expect(toPro).toContainText("Cuesta USD 5 al mes y cuenta desde hoy.");
  await expect(toPro).toContainText("Durante el piloto no se cobra.");
  await toPro.getByRole("button", { name: "Cambiar plan" }).click();
  await expect(page.getByRole("region", { name: "Total al mes" })).toContainText("USD 5");
  await expect(page.getByLabel(`Plan de ${house}`)).toHaveValue("pro");
  // A paid house keeps the card.
  await expect(page.getByRole("button", { name: "Quitar", exact: true })).toHaveCount(0);
  await expectAccessible(page, "Plan with a card");

  // A new house: the owner picks its plan, and none is picked for them.
  const second = "Casa Nueva";
  await page.goto("/es/properties/new/blank");
  const plan = page.getByLabel(/^Plan de esta propiedad/);
  await expect(plan).toHaveValue("");
  await page.getByLabel(/^Nombre de la propiedad/).fill(second);
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 123", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await plan.selectOption({ label: "Business · USD\u00a010 al mes" });
  await expectAccessible(page, "a new house with its plan");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: second, level: 1 })).toBeVisible();
  await expect(page.getByLabel(`Plan de ${second}`)).toHaveValue("business");

  // An admin of the account reads the plans and the card, and changes nothing.
  const context = await browser.newContext({ locale: "es-CR" });
  const admin = await context.newPage();
  const adminEmail = uniqueEmail("billing-admin");
  await signIn(admin, adminEmail);
  addMember(workspaceId, adminEmail, "admin");
  await admin.goto("/es/settings/plan");
  await expect(admin.getByRole("region", { name: "Total al mes" })).toContainText("USD 15");
  await expect(admin.getByText(/^Visa •••• \d{4}$/)).toBeVisible();
  await expect(
    admin.getByText("Solo la persona dueña de la cuenta cambia la tarjeta y los planes."),
  ).toBeVisible();
  await expect(admin.getByRole("combobox", { name: /^Plan de / })).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Cambiar", exact: true })).toHaveCount(0);
  await context.close();

  // With every house back on Free, the card can go.
  await page.goto("/es/settings/plan");
  for (const name of [house, second]) {
    const toFree = await pickPlan(page, name, "Free");
    await toFree.getByRole("button", { name: "Cambiar plan" }).click();
    await expect(page.getByLabel(`Plan de ${name}`)).toHaveValue("free");
  }
  await page.getByRole("button", { name: "Quitar", exact: true }).click();
  const sure = page.getByRole("dialog", { name: "¿Quitar la tarjeta?" });
  await sure.getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByText("Tarjeta quitada.")).toBeVisible();
  await expect(page.getByText("Sin tarjeta", { exact: true })).toBeVisible();
});

/** Spec 039: reply packs, bought with the simulated gateway only (founder 2026-12-21). */
test("the owner buys reply packs, which need a card", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("packs-owner"));
  await publishGuide(page, { name: "Casa Paquetes" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/settings/plan");
  const replies = page.getByRole("region", { name: /^Respuestas de IA, / });
  await expect(replies).toContainText("100 respuestas más por USD 10");
  await expect(replies).toContainText("Se usan cuando se acaban las del mes. Duran 12 meses.");

  // Without a card nothing opens, and the page says why.
  await replies.getByRole("button", { name: "Comprar", exact: true }).click();
  await expect(replies.getByRole("alert")).toHaveText("Agrega una tarjeta para comprar respuestas.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await chooseCard(page, "Agregar tarjeta", /aprueba el cobro/);
  await expect(page.getByText("Tarjeta guardada.")).toBeVisible();

  // How many, what they give, until when, the card and what is paid; a test purchase.
  await replies.getByRole("button", { name: "Comprar", exact: true }).click();
  const buy = page.getByRole("dialog", { name: "Comprar respuestas" });
  await expect(buy.getByRole("button", { name: "Un paquete menos" })).toBeDisabled();
  await buy.getByRole("button", { name: "Un paquete más" }).click();
  await expect(buy.getByText("200 respuestas", { exact: true })).toBeVisible();
  await expect(buy.getByText(/^Visa •••• \d{4}$/)).toBeVisible();
  await expect(buy).toContainText("Compra de prueba: no se cobra nada.");
  await expectAccessible(page, "buying reply packs");
  await buy.getByRole("button", { name: "Pagar USD 20" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Listo, tienes 200 respuestas más")).toBeVisible();
  await expect(replies).toContainText("+ 200 extra");
  await expect(replies).toContainText(/Duran hasta el \d{1,2} \S+ \d{4}/);
  await expect(replies.getByRole("button", { name: "Comprar más", exact: true })).toBeVisible();

  // The security log names the purchase.
  await page.goto("/es/settings/security-log");
  await expect(page.getByText("Respuestas de IA compradas", { exact: true }).first()).toBeVisible();
});

test("a month that could not be charged shows everywhere until staff try it again", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const email = uniqueEmail("billing-unpaid");
  await signIn(page, email);
  const workspaceId = await workspaceIdOf(page);
  await publishGuide(page, { name: "Casa Pendiente" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/settings/plan");
  await chooseCard(page, "Agregar tarjeta", /aprueba el cobro/);
  await expect(page.getByText("Tarjeta guardada.")).toBeVisible();
  // As after the last try on day 8: a declined month of one Pro house.
  runSql(
    `WITH charge AS (
       INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status,
         first_attempt_on, failed_on)
       VALUES ($1, '2026-01', 'USD', 500, 'failed', '2026-02-01', '2026-02-08') RETURNING id
     ), line AS (
       INSERT INTO plan_charge_line (charge_id, property_id, property_name, plan, price_cents,
         days, amount_cents)
       SELECT id, gen_random_uuid(), 'Casa Pendiente', 'pro', 500, 31, 500 FROM charge
     )
     INSERT INTO plan_charge_attempt (charge_id, number, cause, order_number, result,
       decline_code, previous_status, sent_at, confirmed_at)
     SELECT id, 1, 'retry', 'e2e-' || id, 'declined', '05', 'declined', '2026-02-08T14:00:00Z',
       '2026-02-08T14:01:00Z' FROM charge`,
    [workspaceId],
  );

  await page.goto("/es/home");
  const banner = page.locator(".plan-banner");
  await expect(banner).toContainText("No pudimos cobrar tu plan (USD 5).");
  await expect(banner).toContainText("Mientras tanto tienes 50 respuestas de IA al mes");
  await expectAccessible(page, "home with the unpaid banner");
  await banner.getByRole("link", { name: "Cambiar la tarjeta" }).click();
  await expect(page.locator('[data-charge="2026-01"]')).toContainText("La tarjeta no pasó.");
  await expectAccessible(page, "Plan with an unpaid month");

  const staffContext = await browser.newContext({ locale: "es-CR" });
  const staff = await staffContext.newPage();
  await signInAsStaff(staff, "billing-staff");
  await staff.setViewportSize({ width: 1280, height: 900 });
  await openAdmin(staff, "/accounts");
  await staff.getByRole("button", { name: "Tarjeta falló", exact: true }).click();
  await staff.getByLabel("Buscar cuenta o correo").fill(email);
  const row = staff.locator(".ledger-table tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Tarjeta falló");
  await row.getByRole("button").first().click();
  // An unpaid month shows the account's charges at once (spec 039 drawing 08).
  const billing = staff.locator(".account-panel section").filter({ hasText: "Ocultar cobros" });
  const charge = billing.locator('[data-charge="2026-01"]');
  await expect(charge).toContainText("Falló, sin más intentos");
  await expect(charge).toContainText("La tarjeta no pasó · 1 intento");
  await charge.getByRole("button", { name: /^Reintentar/ }).click();
  await charge.getByLabel("Nota (por qué)").fill("La persona dueña avisó que ya hay fondos");
  await expectAccessible(staff, "an account's charges");
  await charge.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(
    staff.getByText("Enviamos el cobro. El resultado aparece en unos minutos."),
  ).toBeVisible();

  // The worker charges the card on file; the gateway confirms it and the receipt goes out.
  await waitForSubject(email, "Recibo");
  await page.goto("/es/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.goto("/es/settings/plan");
  await expect(page.getByText(/^Visa •••• \d{4}$/)).toBeVisible();
  await expect(page.locator('[data-charge="2026-01"]')).toHaveCount(0);

  // Cuentas' «Cobros y límites» says when the plans are charged: not yet, during the pilot.
  await openAdmin(staff, "/accounts");
  await staff.getByRole("button", { name: "Cobros y límites" }).click();
  const start = staff
    .getByRole("dialog", { name: "Cobros y límites" })
    .getByRole("region", { name: "Empezar a cobrar los planes" });
  await expect(start).toContainText("Los planes no se cobran: dura el piloto.");
  await expect(start.getByLabel("Empezar a cobrar desde")).toHaveValue("");
  await expectAccessible(staff, "«Cobros y límites» with the billing start");
  await staffContext.close();
});
