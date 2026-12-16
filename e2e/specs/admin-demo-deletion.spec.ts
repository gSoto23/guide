import { expect, test } from "@playwright/test";
import { querySql, runSql, workspaceIdOf } from "../helpers/db";
import { signIn, uniqueEmail } from "../helpers/guest";
import {
  expectNoViolations,
  expectNoViolationsAtBothSizes,
  openAdmin,
  signInAsStaff,
} from "../helpers/staff";

/**
 * Spec 037 US4: staff delete a partner's demo workspace from «Cuentas», after a dialog that names
 * it, its owner and its houses. A real account never offers it. Fictional accounts only.
 */
test("staff delete a demo account from «Cuentas»", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const hostEmail = uniqueEmail("admin-demo-host");
  const host = await browser.newContext({ locale: "es-CR" });
  const hostPage = await host.newPage();
  await signIn(hostPage, hostEmail);
  const workspaceId = await workspaceIdOf(hostPage);
  await host.close();
  runSql(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source)
     VALUES ($1, 'Casa Agregada a Mano', '{es}', 'needs_details', 'manual')`,
    [workspaceId],
  );

  await signInAsStaff(page, "admin-demo");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/accounts");
  const row = page.locator(".ledger-table tbody tr");
  const panel = page.locator(".account-panel");
  // The list is drawn, so the page is live: text typed before that is lost.
  await expect(row).not.toHaveCount(0);
  await page.getByLabel("Buscar cuenta o correo").fill(hostEmail);
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: /^Abrir/ }).click();
  await expect(panel.getByRole("heading", { name: "Planes y precios" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Eliminar demo" })).toHaveCount(0);

  runSql(`UPDATE workspace SET demo = true, name = 'Demo · Prueba' WHERE id = $1`, [workspaceId]);
  await page.reload();
  await expect(row).not.toHaveCount(0);
  await page.getByLabel("Buscar cuenta o correo").fill(hostEmail);
  await expect(row).toHaveCount(0);
  await page.getByLabel("Incluir demo").check();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Demostración");
  await row.getByRole("button", { name: /^Abrir/ }).click();

  const remove = panel.getByRole("button", { name: "Eliminar demo" });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "¿Eliminar «Demo · Prueba»?" });
  await expect(dialog).toContainText(`Dueño: ${hostEmail}`);
  await expect(dialog.getByRole("listitem")).toHaveText(["Casa Agregada a Mano"]);
  await expect(dialog).toContainText("durante 30 días");
  await expectNoViolationsAtBothSizes(page, "delete demo dialog");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toHaveCount(1);

  await remove.click();
  await dialog.getByRole("button", { name: "Eliminar demo" }).click();
  await expect(page.getByText(/^«Demo · Prueba» eliminada\. Su dueño puede/)).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await expectNoViolations(page, "accounts after deleting a demo");
  expect(
    querySql<{ status: string }>(`SELECT status FROM workspace WHERE id = $1`, [workspaceId]),
  ).toEqual([{ status: "pending_deletion" }]);
});
