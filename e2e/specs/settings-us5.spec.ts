import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 007 US5 (quickstart scenario 6, T038), with spec 025's workspace-only settings (FR-009):
 * from the property's assistant card the owner opens "Test the assistant" on the settings screen
 * with that property chosen, tests a question, and sees the topic, the outcome under the saved
 * settings, and the text. Fake model; fictional data.
 */
test("quickstart 6: test the assistant", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("settings-us5"));
  const guide = await publishGuide(page);

  await page.goto(`/es/properties/${guide.propertyId}`);
  await page
    .locator("section.card", { hasText: "Asistente del chat" })
    .getByRole("link", { name: "Probar el asistente con esta propiedad" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/es/settings/assistant\\?property=${guide.propertyId}#assistant-test$`),
  );
  const panel = page.locator("#assistant-test");
  await expect(panel).toBeInViewport();
  await expect(panel.getByLabel("Propiedad")).toHaveValue(guide.propertyId);
  await panel.getByLabel("Pregunta").fill("¿Cómo abro la caja de llaves?");
  await panel.getByRole("button", { name: "Probar" }).click();
  await expect(panel.getByText("Resultado: Se enviaría al huésped")).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText("Tema: Llegada y acceso")).toBeVisible();
  await expect(panel.getByText("Abre la caja de llaves")).toBeVisible();
});
