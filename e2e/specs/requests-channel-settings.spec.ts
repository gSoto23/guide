import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US3 (FR-024), «Cómo te llegan los pedidos»: the urgent-phone hint says guests see the
 * WhatsApp number when it is empty; a bad email and a bad number show by their fields; a save over
 * someone else's shows the conflict and the latest saved data. The channel switch without a value
 * is covered by requests-whatsapp. All numbers and addresses are fictional.
 */
test("«Cómo te llegan los pedidos»: hints, field errors and a version conflict", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("channels"));
  await page.goto("/es/requests");
  const card = page.getByRole("region", { name: "Cómo te llegan los pedidos" });
  await expect(
    card.getByText(/tus huéspedes ven ahí el número de WhatsApp, aunque no recibas pedidos/),
  ).toBeVisible();
  const save = card.getByRole("button", { name: "Guardar" });

  await card.getByLabel("Email", { exact: true }).fill("no-es-un-email");
  await save.click();
  await expect(card.getByText("Revisa los campos marcados.")).toBeVisible();
  await expect(card.getByText("Revisa el email.")).toBeVisible();
  await expect(card.getByLabel("Email", { exact: true })).toHaveAttribute("aria-invalid", "true");

  await card.getByLabel("Email", { exact: true }).fill("anfitrion@example.com");
  await card.getByLabel("Número de WhatsApp").fill("12");
  await save.click();
  await expect(card.getByText(/^Revisa el número/)).toBeVisible();
  await expect(card.getByLabel("Número de WhatsApp")).toHaveAttribute("aria-invalid", "true");
  await expect(card.getByText("Revisa el email.")).toHaveCount(0);

  await card.getByLabel("Número de WhatsApp").fill("8888 7777");
  await save.click();
  await expect(card.getByText("Guardado.")).toBeVisible();

  // Someone else saves meanwhile: the card says so and shows what they saved.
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
  await expect(
    card.getByText("Alguien más cambió estos datos. Te mostramos lo último guardado."),
  ).toBeVisible();
  await expect(card.getByLabel("Número de WhatsApp")).toHaveValue("+50688886666");
  await expect(card.getByLabel("Teléfono para urgencias")).toHaveValue("");
  await expect(card.getByLabel("Recibir pedidos por WhatsApp")).toBeChecked();
});
