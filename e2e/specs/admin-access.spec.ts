import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, grantStaff, openAdmin, signInAsStaff } from "../helpers/staff";
import { addVirtualAuthenticator } from "../helpers/webauthn";

/**
 * Spec 027 US1 (T017, quickstart 2): the staff door. A host and a signed-out visitor get not found,
 * with a 404 from the server like an unknown path (research R2, follow-up F4); a staff member who signed
 * in with a passkey lands on «Comercios y ofertas» in the admin frame; one who signed in with an
 * emailed code confirms with the passkey first. Axe at 375 and 1280 px. Fictional accounts only.
 */
test("a host gets not found at /es/admin, and nothing of the admin frame", async ({
  page,
  request,
}) => {
  // Signed out (the request fixture shares no cookies with the page): a server 404.
  const signedOut = await request.get("/es/admin/businesses", { maxRedirects: 0 });
  expect(signedOut.status()).toBe(404);
  expect(await signedOut.text()).not.toMatch(/Admin Guidesk|Comercios y ofertas/);
  await signIn(page, uniqueEmail("admin-host"));
  const response = await page.goto("/es/admin");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByText("Admin Guidesk")).toHaveCount(0);
  expect((await page.request.get("/api/v1/admin/me")).status()).toBe(404);
});

test("staff with a passkey land on «Comercios y ofertas» in the admin frame", async ({ page }) => {
  test.setTimeout(120_000);
  await signInAsStaff(page, "admin-door");
  const door = await page.goto("/es/admin/businesses");
  expect(door?.status()).toBe(200);
  await openAdmin(page);
  await expect(page.getByRole("heading", { name: "Comercios y ofertas" })).toBeVisible();
  await expect(page.getByText("Admin", { exact: true }).first()).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoViolations(page, "admin businesses at 375 px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByText("Equipo Guidesk · Admin Guidesk")).toBeVisible();
  await expect(page.getByRole("link", { name: "Cuentas" }).first()).toBeVisible();
  await expectNoViolations(page, "admin businesses at 1280 px");
});

test("staff signed in with an emailed code confirm with the passkey first", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signInAsStaff(page, "admin-stepup");
  await page.goto("/es/settings/security");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/es\/sign-in/);
  await signIn(page, email);
  await page.goto("/es/admin");
  // The door's heading and the step-up modal over it share the title: the modal is the target.
  const confirm = page.getByRole("dialog", { name: "Confirma que eres tú" });
  await expect(confirm.getByRole("heading", { name: "Confirma que eres tú" })).toBeFocused();
  await expectNoViolations(page, "admin passkey confirmation");
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(page.getByRole("heading", { name: "Comercios y ofertas" })).toBeVisible();
});

test("staff without a passkey are sent to add one", async ({ page }) => {
  await addVirtualAuthenticator(page);
  const email = uniqueEmail("admin-nopasskey");
  await signIn(page, email);
  grantStaff(email);
  await page.goto("/es/admin");
  await expect(page.getByRole("heading", { name: "Necesitas una passkey" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Agregar una passkey" })).toHaveAttribute(
    "href",
    "/es/settings/security",
  );
});
