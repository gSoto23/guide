import { expect, test } from "@playwright/test";
import { runSql, workspaceIdOf } from "../helpers/db";
import { signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US6 (T050, quickstart 7; spec 039 drawing 08): find a host account by email, give +50
 * replies with a note, correct the top-up, change a house's plan and the plan for extra houses
 * (spec 034a US2), and set the AI-help cap in «Cobros y límites». Fictional accounts only.
 */
test("staff look after a host account from «Cuentas»", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const hostEmail = uniqueEmail("admin-accounts-host");
  const host = await browser.newContext({ locale: "es-CR" });
  const hostPage = await host.newPage();
  await signIn(hostPage, hostEmail);
  runSql(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source)
     VALUES ($1, 'Casa Planes', '{es}', 'needs_details', 'manual')`,
    [await workspaceIdOf(hostPage)],
  );
  await host.close();

  await signInAsStaff(page, "admin-accounts");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/accounts");
  await expect(page.getByRole("heading", { name: "Cuentas", level: 1 })).toBeVisible();
  await expect(page.getByText(/cuentas? de anfitri(ón|ones) · .+ casas?$/)).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Ver cuentas" }).getByRole("button", { name: /^Todas \d+$/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expectNoViolations(page, "accounts at 1280 px");

  await page.getByLabel("Buscar cuenta o correo").fill(hostEmail);
  const row = page.locator(".ledger-table tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(hostEmail);
  await expect(row).toContainText("1 casa");
  await expect(row).toContainText("1 Free");
  await expect(row).toContainText("Al día");
  await row.getByRole("button").first().click();

  const panel = page.locator(".account-panel");
  await expect(row).toHaveClass(/is-selected/);
  // Spec 039 review: beside the panel the table fits from 1440 px, as drawn, and is never cut;
  // at 1280 px the accounts are the stacked rows, the open one marked.
  const stacked = page.locator(".ledger-rows li").filter({ hasText: hostEmail });
  await expect(page.locator(".ledger-table")).toBeHidden();
  await expect(stacked).toBeVisible();
  await expect(stacked.locator(".account-open")).toHaveAttribute("aria-current", "true");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(row).toBeVisible();
  const table = page.locator(".ledger-table");
  const cut = await table.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(cut, "the table beside the panel at 1440 px").toBeLessThanOrEqual(0);
  const [tableBox, panelBox] = [(await table.boundingBox())!, (await panel.boundingBox())!];
  expect(tableBox.x + tableBox.width).toBeLessThanOrEqual(panelBox.x);
  await page.setViewportSize({ width: 1280, height: 800 });
  // FR-108: the panel is as tall as what it holds and the page scrolls; no scroll of its own hides
  // «Regalar respuestas» below the fold.
  const ownScroll = await panel.evaluate((element) => element.scrollHeight - element.clientHeight);
  expect(ownScroll, "the panel's own scroll at 1280 px").toBeLessThanOrEqual(0);
  // Nothing in it runs past its right edge, nor widens the page.
  const wide = await panel.evaluate((element) => {
    const edge = element.getBoundingClientRect().right;
    return [...element.querySelectorAll<HTMLElement>("*")]
      .filter((child) => child.getClientRects().length > 0)
      .filter((child) => child.getBoundingClientRect().right > edge + 0.5)
      .map((child) => `${child.tagName.toLowerCase()}.${child.className}`)
      .slice(0, 5);
  });
  expect(wide, "what runs past the panel at 1280 px").toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    "the page's sideways scroll at 1280 px",
  ).toBeLessThanOrEqual(0);
  const topUp = panel.locator("section").filter({ hasText: "Regalar respuestas" });
  await expect(topUp).toContainText("Para compensar un problema");
  await topUp.getByRole("button", { name: /^\+100/ }).click();
  await expect(topUp.getByRole("radio", { name: "+100" })).toBeChecked();
  await topUp.getByRole("radio", { name: "+50" }).check();
  await topUp.getByLabel("Nota (por qué)").fill("Prueba de recarga");
  await topUp.getByRole("button", { name: "Regalar", exact: true }).click();
  await expect(panel.getByText("Recarga de 50 respuestas agregada.")).toBeVisible();
  await expect(topUp).toContainText("Quedan 50 de 50");

  await topUp.getByRole("button", { name: "Corregir" }).click();
  await topUp.getByLabel("Quedan", { exact: true }).fill("20");
  await topUp.getByLabel("Nota (por qué)").last().fill("Era de 20");
  await topUp.getByRole("button", { name: "Guardar corrección" }).click();
  await expect(panel.getByText("Recarga corregida: quedan 20.")).toBeVisible();
  await expect(topUp).toContainText("Quedan 20 de 20");

  const plan = panel.locator("section").filter({ hasText: "Planes y precios" });
  await expect(plan).toContainText("Límite y precios de lista");
  await plan.getByLabel("Casa Planes").selectOption("pro");
  await plan.getByRole("button", { name: "Cambiar" }).click();
  await plan.getByRole("radio", { name: "Business" }).check();
  await plan.getByLabel("Respuestas de IA al mes").fill("2000");
  await plan.getByLabel("Precio Pro por casa (USD)").fill("4,50");
  await plan.getByLabel("Nota (por qué)").fill("Socio piloto");
  await plan.getByRole("button", { name: "Guardar planes" }).click();
  await expect(panel.getByText("Planes guardados.")).toBeVisible();
  await expect(panel.locator(".account-figures")).toContainText(/USD\s4,50\s*al mes/);
  await expect(panel.locator(".account-figures")).toContainText(/de 2000/);
  await expect(plan).toContainText(
    /Tope de 2000 respuestas · Pro a USD\s4,50 · casas nuevas en Business/,
  );
  await expect(row).toContainText("1 Pro");
  await expectNoViolations(page, "account panel");

  // «Cobros y límites»: the AI-help cap and when plans are charged, in a dialog.
  await page.getByRole("button", { name: "Cobros y límites" }).click();
  const tools = page.getByRole("dialog", { name: "Cobros y límites" });
  await expect(tools.getByRole("region", { name: "Empezar a cobrar los planes" })).toBeVisible();
  const cap = tools.getByLabel("Ayuda con IA por propiedad (al mes)");
  // The dialog reads the cap when it opens: wait for it before keeping it.
  await expect(cap).toHaveValue(/^\d+$/);
  const before = await cap.inputValue();
  const limits = tools.getByRole("region", { name: "Límites" });
  await cap.fill("40");
  await limits.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(tools.getByText("Ayuda con IA: 40 al mes por propiedad.")).toBeVisible();
  await cap.fill(before);
  await limits.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(tools.getByText(`Ayuda con IA: ${before} al mes por propiedad.`)).toBeVisible();
  await expectNoViolations(page, "«Cobros y límites»");
  await tools.getByRole("button", { name: "Cerrar" }).click();
  await expect(tools).toBeHidden();

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".ledger-rows li").filter({ hasText: hostEmail })).toBeVisible();
  // From the top: axe measures controls that sit under the fixed bottom bar at that scroll.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoViolations(page, "accounts at 375 px");
});
