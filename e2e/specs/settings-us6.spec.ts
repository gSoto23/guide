import { expect, test } from "@playwright/test";
import { publishGuide, setAssistantSettings, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 007 US6 (quickstart scenario 7, T042): the saved settings show in the test chat beside
 * the preview (spec 032b): with the formal tone saved, a question the guide doesn't cover gets the
 * formal booking-platform text the guest would get.
 */
test("quickstart 7: settings in the assistant test", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("settings-us6"));
  const guide = await publishGuide(page);
  await setAssistantSettings(page, guide, { tone: "formal" });

  await page.goto(`/es/properties/${guide.propertyId}/guide/preview`);
  await page.getByRole("button", { name: "Probar el chat" }).click();
  const chat = page.getByRole("dialog");
  await chat.getByLabel("Escribe una pregunta de prueba").fill("¿Venden helados de mango?");
  await chat.getByRole("button", { name: "Enviar" }).click();
  await expect(chat.locator(".bubble-answer").last()).toContainText(
    "Escríbale a su anfitrión por los mensajes de la plataforma de su reserva.",
    { timeout: 20_000 },
  );
});
