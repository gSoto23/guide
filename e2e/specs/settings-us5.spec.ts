import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 007 US5 (quickstart scenario 6, T038), moved by spec 032b: from the guide card on the
 * house's Resumen the owner opens the test chat beside the preview, asks a question, and sees the
 * reply from the published guide and the block it came from. Fake model; fictional data.
 */
test("quickstart 6: test the assistant", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("settings-us5"));
  const guide = await publishGuide(page);

  await page.goto(`/es/properties/${guide.propertyId}`);
  // Spec 032b: the guide card on Resumen opens the test chat beside the preview.
  await page.getByRole("link", { name: "Probar el chat de esta propiedad" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/es/properties/${guide.propertyId}/guide/preview#test-chat$`),
  );
  // On a phone the link opens the chat as a sheet.
  const chat = page.getByRole("dialog");
  await expect(chat.getByRole("heading", { name: "Probar el chat" })).toBeVisible();
  await chat.getByLabel("Escribe una pregunta de prueba").fill("¿Cómo abro la caja de llaves?");
  await chat.getByRole("button", { name: "Enviar" }).click();
  await expect(chat.locator(".bubble-answer").last()).toContainText("Abre la caja de llaves", {
    timeout: 20_000,
  });
  await expect(chat.getByText("Bloque: Bienvenida y check-in")).toBeVisible();
});
