import { expect, test } from "@playwright/test";
import { assistantSettings, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 005 US4 (quickstart scenario 4, T034), on feature 007's settings screen as spec 025 left
 * it (FR-009): the assistant settings are the tone, the contacts, and the instructions for the
 * whole workspace and nothing else (spec 025 US2 scenario 8); the old per-property page redirects
 * to the property (FR-012) and its API is gone.
 */
test("quickstart 4: assistant settings are per workspace", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("chat-us4"));
  const guide = await publishGuide(page);

  await page.goto("/es/settings/assistant");
  await expect(page.getByRole("heading", { name: "Asistente del chat", level: 1 })).toBeVisible();
  await expect(
    page.getByText("Estos ajustes se aplican a todas las propiedades del espacio."),
  ).toBeVisible();
  for (const name of ["Tono", "A quién avisar", "Instrucciones para el asistente"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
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
