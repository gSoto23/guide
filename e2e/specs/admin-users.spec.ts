import { expect, test } from "@playwright/test";
import { runSql } from "../helpers/db";
import { uniqueEmail } from "../helpers/guest";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { expectNoViolationsAtBothSizes, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 039 «Usuarios» (design D1): the master invites an email, which lands its owner back on the
 * admin after signing in, and removes an invitation with a new passkey confirmation; another
 * administrator sees the list with no buttons. Fictional accounts only.
 */
test("the master adds and removes administrators; the others only read", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const master = await signInAsStaff(page, "admin-users-master");
  // What `staff:master` does from the terminal.
  runSql(`UPDATE "user" SET is_master = false WHERE is_master`);
  runSql(`UPDATE "user" SET is_master = true WHERE lower(email) = lower($1)`, [master]);

  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/users");
  await expect(page.getByRole("heading", { name: "Usuarios", level: 1 })).toBeVisible();
  await expect(page.getByText("No se puede quitar")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "«Usuarios» for the master");

  // Step 1, the email; the sign-in passkey is still fresh and unused, so no second prompt yet.
  const invited = uniqueEmail("admin-users-invited");
  await page.getByRole("button", { name: "Agregar administrador" }).click();
  const dialog = page.getByRole("dialog", { name: "Agregar administrador" });
  await dialog.getByLabel("Correo").fill(invited);
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText(`Le enviamos un correo a ${invited}.`)).toBeVisible();
  const row = page.locator(".staff-row").filter({ hasText: invited });
  await expect(row).toContainText("Pendiente");
  await waitForSubject(invited, "Te agregaron como administrador de Guidesk");

  // The invited person follows the email's link to sign in, and comes back to the admin. The admin
  // itself answers 404 to the signed out (spec 027 R2).
  const other = await browser.newContext({ locale: "es-CR" });
  const otherPage = await other.newPage();
  const signedOut = await otherPage.goto("/es/admin");
  expect(signedOut?.status()).toBe(404);
  await otherPage.goto("/es/sign-in?to=admin");
  await otherPage.getByLabel("Tu correo").fill(invited);
  await otherPage.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(otherPage).toHaveURL(/\/es\/verify/);
  await waitForSubject(invited, "Tu código de Guidesk");
  await otherPage.getByLabel("Código").fill(await latestCodeFor(invited));
  await otherPage.getByRole("button", { name: "Entrar" }).click();
  await expect(otherPage).toHaveURL(/\/es\/admin$/);
  await expect(otherPage.getByRole("heading", { name: "Necesitas una passkey" })).toBeVisible();
  await other.close();

  // Another administrator reads the list, with no buttons.
  const second = await browser.newContext({ locale: "es-CR" });
  const secondPage = await second.newPage();
  await signInAsStaff(secondPage, "admin-users-other");
  await openAdmin(secondPage, "/users");
  await expect(
    secondPage.getByText(/^Solo .+ puede agregar o quitar administradores\.$/),
  ).toBeVisible();
  await expect(secondPage.locator(".staff-row").filter({ hasText: invited })).toBeVisible();
  await expect(secondPage.getByRole("button", { name: /^Quitar acceso/ })).toHaveCount(0);
  await expect(secondPage.getByRole("button", { name: "Agregar administrador" })).toHaveCount(0);
  await second.close();

  // A second change needs a new confirmation, which says what it's for.
  const pending = uniqueEmail("admin-users-pending");
  runSql(`INSERT INTO staff_invitation (email, created_by) SELECT $1, id FROM "user" WHERE lower(email) = lower($2)`, [pending, master]);
  await page.reload();
  await page.getByRole("button", { name: `Quitar acceso a ${pending}` }).click();
  await page.getByRole("button", { name: "Quitar invitación" }).click();
  await expect(page.getByText(`Vas a quitar la invitación de ${pending}.`)).toBeVisible();
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(page.getByText(`Quitamos la invitación de ${pending}.`)).toBeVisible();
  await expect(page.locator(".staff-row").filter({ hasText: pending })).toHaveCount(0);
});
