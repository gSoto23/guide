import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { drawnPhoto as photo } from "../helpers/photo";

/**
 * Feature 016: a cover photo through the real upload pipeline (US1), photo prompts (US3), and
 * initials avatars (US4). The photo is a JPEG drawn in the page.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map((v) => ({
      rule: v.id,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
    })),
    `axe violations on ${screen}`,
  ).toEqual([]);
}

test("a cover photo shows on the property, the list, and the guest guide (US1)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  await signIn(page, uniqueEmail("photos-cover"));
  const guide = await publishGuide(page);

  await page.goto(`/es/properties/${guide.propertyId}`);
  await expect(page.getByRole("button", { name: "Agregar foto" })).toBeVisible();
  await page
    .locator(".cover-actions input[type=file]")
    .setInputFiles({ name: "casa.jpg", mimeType: "image/jpeg", buffer: await photo(page) });
  // Processing runs in the worker; the cover appears once the photo is ready.
  await expect(page.locator("img.cover-photo")).toBeVisible({ timeout: 120_000 });
  await expect(
    page.getByRole("status").filter({ hasText: "Foto de portada guardada." }),
  ).toBeVisible();
  // The button that added it is gone: focus is on the one that changes it.
  await expect(page.getByRole("button", { name: "Editar foto" })).toBeFocused();
  // Spec 036a FR-028: one «Editar foto» on the photo opens a sheet with the description and
  // the other actions.
  await expect(page.getByRole("button", { name: "Quitar foto" })).toHaveCount(0);
  await page.getByRole("button", { name: "Editar foto" }).click();
  const sheet = page.getByRole("dialog", { name: "Foto de portada" });
  await expect(sheet.getByRole("button", { name: "Cambiar foto" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Quitar foto" })).toBeVisible();
  await sheet.getByLabel("Descripción de la foto").fill("Fachada con palmeras");
  await sheet.getByRole("button", { name: "Guardar descripción" }).click();
  await expect(page.locator("img.cover-photo")).toHaveAttribute("alt", "Fachada con palmeras");
  await expectNoViolations(page, "the cover photo sheet");
  await sheet.getByRole("button", { name: "Listo" }).click();
  await expect(sheet).toHaveCount(0);
  await expectNoViolations(page, "property with a cover");

  await page.goto("/es/properties");
  await expect(page.locator("img.property-thumb")).toHaveCount(1);

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const link = (await page.locator(".share-url code").textContent()) ?? "";
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(`${link}/es`);
  const cover = guest.locator("img.cover");
  await expect(cover).toHaveAttribute("alt", "Fachada con palmeras");
  await expect(guest.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/api\/v1\/guest\/media\/.+\/large$/,
  );
  await context.close();
});

test("sections suggest photos and the team shows initials (US3, US4)", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("photos-prompt"));
  const guide = await publishGuide(page);
  await page.goto(`/es/properties/${guide.propertyId}/guide`);
  await page
    .getByRole("link", { name: /^Bienvenida y check-in/ })
    .first()
    .click();
  await expect(page.locator(".photo-prompt")).toContainText("Una foto de la puerta");

  await page.goto("/es/settings#equipo");
  await expect(page.locator(".setting-lead .avatar")).toHaveCount(1);
});
