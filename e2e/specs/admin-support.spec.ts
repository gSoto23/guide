import { expect, test } from "@playwright/test";
import { querySql } from "../helpers/db";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";
import { addPagePasskeyPicker } from "../helpers/webauthn";

/**
 * Spec 046 part C (drawings 3 and 4): staff enter a client's account from Admin with a reason and
 * their passkey (a virtual authenticator here), work on a house with the codes hidden, find every
 * other page closed, leave with «Salir», and the owner's security log shows the visit. Spec 047
 * part B: a password manager's passkey picker works, the house page has its cards, and support gets
 * the blank form, no order tabs and no chat test. Fictional accounts and example.com addresses only.
 */
test("staff enter an account for support, replace the Wi-Fi password unseen, and leave", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const hostEmail = uniqueEmail("support-host");
  const host = await browser.newContext({ locale: "es-CR" });
  const hostPage = await host.newPage();
  await signIn(hostPage, hostEmail);
  const guide = await publishGuide(hostPage, { name: "Casa Brisa" });

  await signInAsStaff(page, "support");
  await addPagePasskeyPicker(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/accounts");
  await page.getByLabel("Buscar cuenta o correo").fill(hostEmail);
  const row = page.locator(".ledger-table tbody tr");
  await expect(row).toHaveCount(1);
  await row.getByRole("button").first().click();
  const panel = page.locator(".account-panel");
  await expect(panel.getByRole("button", { name: "Agregar casa" })).toBeVisible();
  await panel
    .locator(".account-house")
    .filter({ hasText: "Casa Brisa" })
    .getByRole("button", { name: "Casa Brisa" })
    .click();
  await panel.getByRole("button", { name: "Editar casa" }).click();

  // Drawing 3: a reason first, then the staff member's own passkey.
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: /^Entrar a / })).toBeVisible();
  await dialog.getByRole("button", { name: "Entrar con mi passkey" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Escribe el motivo, de 3 a 200 caracteres.");
  await expectNoViolations(page, "support entry dialog");
  await dialog.getByLabel("Motivo").fill("Completar la guía");
  // Spec 047 FR-B01 (PR #111's fix): while the passkey request waits the dialog isn't modal, so a
  // picker that a password manager draws into the page can be clicked; closing it makes the dialog
  // modal again, ready for another try.
  const enter = dialog.getByRole("button", { name: "Entrar con mi passkey" });
  const isModal = () => dialog.evaluate((element) => element.matches(":modal"));
  expect(await isModal()).toBe(true);
  await enter.click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Confirma con tu passkey en la ventana de tu navegador o de tu gestor de contraseñas.",
  );
  expect(await isModal()).toBe(false);
  await page.getByRole("button", { name: "Close the passkey picker" }).click();
  await expect(enter).toBeEnabled();
  expect(await isModal()).toBe(true);
  await expect(page).toHaveURL(/\/es\/admin\/accounts/);
  await enter.click();
  await page.getByRole("button", { name: "Log in with a passkey" }).click();

  // Drawing 4: the banner, the support menu, and the house with its codes hidden.
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}$`));
  const banner = page.locator(".support-banner");
  await expect(banner).toContainText("como Guidesk");
  await expect(banner).toContainText(/quedan (59|60) min/);
  await expect(page.getByRole("heading", { name: "Casa Brisa", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Datos y fotos/ })).toBeVisible();
  const card = page.locator(".support-house");
  await expect(card).toContainText("Clave del Wi-Fi");
  // The host saved no Wi-Fi password, so there is nothing to hide yet.
  await expect(card).toContainText("Sin definir");
  const menu = page.locator(".side-nav");
  await expect(menu.getByRole("link", { name: "Propiedades" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Calendario" })).toBeHidden();
  await expect(menu.getByRole("link", { name: "Ganancias" })).toBeHidden();
  await expectNoViolations(page, "support house page");
  // Spec 047 FR-B02 (drawing 4): two columns of cards from 1024 px, one on a phone, and the banner
  // stays at the top while the page scrolls (FR-B06).
  const columns = () =>
    card.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
  expect(await columns()).toBe(2);
  await page.setViewportSize({ width: 390, height: 500 });
  expect(await columns()).toBe(1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await banner.boundingBox())!.y).toBeLessThan(1);
  await page.setViewportSize({ width: 1280, height: 800 });

  // FR-B03 to FR-B05: «Agregar propiedad» opens the blank form, Extras has no order tabs, and the
  // preview has no chat test.
  await page.goto("/es/properties");
  await page.getByRole("link", { name: "Agregar propiedad" }).click();
  await expect(page).toHaveURL(/\/es\/properties\/new\/blank$/);
  await expect(
    page.getByRole("heading", { name: "Confirma los datos de la propiedad" }),
  ).toBeVisible();
  await page.goto("/es/extras/catalog");
  await expect(page.getByRole("heading", { name: "Extras", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Secciones de Extras" })).toHaveCount(0);
  await page.goto(`/es/properties/${guide.propertyId}/guide/preview`);
  await expect(page.locator("iframe.guest-frame")).toBeVisible();
  await expect(page.getByText("Probar el chat")).toHaveCount(0);

  // Any other page is closed, with the banner still there.
  await page.goto("/es/calendar");
  await expect(page.getByRole("heading", { name: "No encontramos lo que buscas." })).toBeVisible();
  await expect(banner).toBeVisible();

  // A new Wi-Fi password, typed without seeing the stored one.
  await page.goto(`/es/properties/${guide.propertyId}/details`);
  const wifiField = page.locator("#house-wifi-password-value");
  await expect(wifiField).toHaveValue("");
  // Support never shares the password; only the host can (B1).
  const share = page.getByRole("checkbox", { name: /Mostrar la contraseña/ });
  await expect(share).toBeDisabled();
  await expect(share).toHaveAccessibleDescription("Solo el anfitrión puede activarlo.");
  const typed = ["Brisa", "Wifi", String(Date.now() % 1000)].join("-");
  await wifiField.fill(typed);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expect(wifiField).toHaveValue("");

  // Back on the house, the new password is set and hidden.
  await page.goto(`/es/properties/${guide.propertyId}`);
  await expect(card).toContainText("Oculta");
  await expect(page.locator("body")).not.toContainText(typed);
  const [access] = querySql<{ changed: boolean; ended_at: string | null }>(
    `SELECT changed, ended_at FROM support_access WHERE workspace_id = $1`,
    [guide.workspaceId],
  );
  expect(access).toEqual({ changed: true, ended_at: null });

  // «Salir» ends the access and goes back to the account in Admin.
  await banner.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/es\/admin\/accounts\?account=/);
  await expect(page.locator(".support-banner")).toHaveCount(0);

  // The owner's log names Guidesk, the reason, and that something changed.
  await hostPage.goto("/es/settings/security-log");
  await expect(
    hostPage.getByText("Guidesk entró a tu cuenta para darte soporte: «Completar la guía»"),
  ).toBeVisible();
  await expect(hostPage.getByText("Guidesk salió de tu cuenta e hizo cambios")).toBeVisible();
  await host.close();
});
