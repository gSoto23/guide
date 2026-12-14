import { expect, test } from "@playwright/test";
import { assistantSettings, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 005 US4 (quickstart scenario 4, T034), on the Asistente card of «Ajustes» (spec 032c;
 * spec 025 FR-009): the assistant settings are the tone, the contacts, and the instructions for the
 * whole workspace and nothing else (spec 025 US2 scenario 8); the old per-property page redirects
 * to the property (FR-012) and its API is gone.
 */
test("quickstart 4: assistant settings are per workspace", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("chat-us4"));
  const guide = await publishGuide(page);

  // Spec 032c: the settings are the Asistente card of «Ajustes».
  await page.goto("/es/settings/assistant");
  await expect(page).toHaveURL(/\/es\/settings#asistente$/);
  const card = page.getByRole("region", { name: "Asistente" });
  await expect(card).toBeInViewport();
  await expect(
    card.getByText("Estos ajustes se aplican a todas las propiedades del espacio."),
  ).toBeVisible();
  for (const name of ["Tono", "Contactos", "A quién avisar"]) {
    await expect(card.getByRole("group", { name, exact: true })).toBeVisible();
  }
  await expect(card.getByLabel("Instrucciones", { exact: true })).toBeVisible();
  await expect(page.locator(".topic-rows")).toHaveCount(0);
  await expect(page.getByLabel("Activar horas de silencio")).toHaveCount(0);

  const settings = await assistantSettings(page, guide);
  expect(Object.keys(settings).sort()).toEqual([
    "canEdit",
    "contacts",
    "instructions",
    "members",
    "tone",
    "version",
  ]);

  await page.goto(`/es/properties/${guide.propertyId}/assistant`);
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}$`));
  expect((await page.request.get(`${guide.base}/assistant`)).status()).toBe(404);
});
