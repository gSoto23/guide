import { expect, test } from "@playwright/test";
import { publishGuide, setAssistantSettings, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 007 US6 (quickstart scenario 7, T042): the saved settings show in why the assistant
 * replies as it does. Spec 025 removed the conversation pages, so the owner reads it in "Test the
 * assistant" (FR-009): with the formal tone saved, a question the guide doesn't cover shows the
 * hand-off outcome, its reason, and the formal booking-platform text the guest would get.
 */
test("quickstart 7: settings in the assistant test", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("settings-us6"));
  const guide = await publishGuide(page);
  await setAssistantSettings(page, guide, { tone: "formal" });

  await page.goto(`/es/settings/assistant?property=${guide.propertyId}`);
  const panel = page.locator("section.card", { hasText: "Probar el asistente" });
  await panel.getByLabel("Pregunta").fill("¿Venden helados de mango?");
  await panel.getByRole("button", { name: "Probar" }).click();
  await expect(
    panel.getByText(
      "Resultado: No responde: le pide al huésped escribirte por la plataforma de su reserva",
    ),
  ).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText("Motivo: El asistente no sabía")).toBeVisible();
  await expect(
    panel.getByText("Escríbale a su anfitrión por los mensajes de la plataforma de su reserva."),
  ).toBeVisible();
});
