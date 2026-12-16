import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US3 (FR-024), on the Asistente card of «Ajustes» since spec 032c (FR-012, FR-017): the
 * urgent-phone hint says guests see the WhatsApp number when it is empty; a bad email and a bad
 * number show by their fields; a save over someone else's says so and keeps what the host typed,
 * and the next save keeps it. Extras shows the channels read-only. The channel switch without a
 * value is covered by requests-whatsapp. All numbers and addresses are fictional.
 */
test("the contacts in «Ajustes»: hints, field errors and a version conflict", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("channels"));
  await page.goto("/es/extras");
  const summary = page.getByRole("region", { name: "Cómo te llegan los pedidos" });
  await expect(summary).toContainText("Desactivado");
  await summary.getByRole("link", { name: "Cambiar en Ajustes" }).click();
  await expect(page).toHaveURL(/\/es\/settings\/assistant$/);

  const card = page.getByRole("region", { name: "Asistente", exact: true });
  await expect(
    card.getByText(/tus huéspedes ven ahí el número de WhatsApp, aunque no recibas pedidos/),
  ).toBeVisible();
  const save = card.getByRole("button", { name: "Guardar ajustes" });
  const email = card.getByLabel("Correo para pedidos", { exact: true });

  await email.fill("no-es-un-email");
  await save.click();
  await expect(card.getByText("Revisa los campos marcados.")).toBeVisible();
  await expect(card.getByText("Revisa el correo.")).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");

  await email.fill("anfitrion@example.com");
  await card.getByLabel("Número de WhatsApp").fill("12");
  await save.click();
  await expect(card.getByText(/^Revisa el número/)).toBeVisible();
  await expect(card.getByLabel("Número de WhatsApp")).toHaveAttribute("aria-invalid", "true");
  await expect(card.getByText("Revisa el correo.")).toHaveCount(0);

  await card.getByLabel("Número de WhatsApp").fill("8888 7777");
  await save.click();
  await expect(card.getByText("Ajustes guardados.")).toBeVisible();

  // Someone else saves meanwhile: the card says so and keeps what the host typed.
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const contact = `/api/v1/workspaces/${me.lastWorkspaceId}/contact`;
  const current = (await (await page.request.get(contact)).json()) as { version: number };
  const other = await page.request.put(contact, {
    data: {
      whatsappNumber: "8888 6666",
      whatsappEnabled: true,
      email: "anfitrion@example.com",
      emailEnabled: false,
      urgentPhone: null,
      version: current.version,
    },
  });
  expect(other.ok(), await other.text()).toBe(true);
  await card.getByLabel("Teléfono para urgencias").fill("8888 5555");
  await save.click();
  await expect(card.getByText(/^Alguien más guardó cambios mientras editabas\./)).toBeVisible();
  await expect(card.getByLabel("Teléfono para urgencias")).toHaveValue("8888 5555");
  await expect(card.getByLabel("Número de WhatsApp")).toHaveValue("+50688887777");

  // Saving again keeps the host's values over the other save.
  await save.click();
  await expect(card.getByText("Ajustes guardados.")).toBeVisible();
  const saved = (await (await page.request.get(contact)).json()) as {
    whatsappNumber: string;
    urgentPhone: string;
  };
  expect(saved).toMatchObject({ whatsappNumber: "50688887777", urgentPhone: "50688885555" });
  await expect(card.getByLabel("Teléfono para urgencias")).toHaveValue("+50688885555");
});
