import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US3 (FR-024), in «Contactos y avisos» since 2026-12-16: the urgent-phone hint says guests
 * see the WhatsApp number when it is empty; a bad email and a bad number show by their field; a save
 * over someone else's says so, keeps what the host typed and shows the rest as it is now, and the
 * next save goes through without undoing the other one; a channel left without its value turns off.
 * Extras says which channels are on. A switch without a value is covered by requests-whatsapp. All
 * numbers and addresses are fictional.
 */
test("«Contactos y avisos»: hints, field errors and a version conflict", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("channels"));
  await page.goto("/es/extras");
  await expect(page.getByText(/^No tienes WhatsApp ni correo activos/)).toBeVisible();
  await page.getByRole("link", { name: "Cambiar", exact: true }).click();
  await expect(page).toHaveURL(/\/es\/settings\/contacts$/);

  const section = page.getByRole("region", { name: "Contactos y avisos", exact: true });
  const save = section.getByRole("button", { name: "Guardar", exact: true });
  const saved = section.getByText("Guardado.");
  const email = section.getByLabel("Correo para pedidos", { exact: true });
  const whatsapp = section.getByLabel("Número de WhatsApp");
  const urgent = section.getByRole("textbox", { name: "Teléfono para urgencias" });

  // The editor takes the focus, and gives it back to its button.
  await section.getByRole("button", { name: "Agregar Pedidos por correo" }).click();
  await expect(email).toBeFocused();
  await section.getByRole("button", { name: "Cancelar" }).click();
  await expect(section.getByRole("button", { name: "Agregar Pedidos por correo" })).toBeFocused();

  await section.getByRole("button", { name: "Agregar Pedidos por correo" }).click();
  await email.fill("no-es-un-email");
  await save.click();
  await expect(section.getByText("Revisa el correo.")).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await email.fill("anfitrion@example.com");
  await save.click();
  await expect(saved).toBeVisible();
  await expect(section.getByText("anfitrion@example.com")).toBeVisible();
  // Adding the value doesn't turn the channel on.
  await expect(section.getByRole("switch", { name: "Pedidos por correo" })).not.toBeChecked();

  await section.getByRole("button", { name: "Agregar Pedidos por WhatsApp" }).click();
  await whatsapp.fill("12");
  await save.click();
  await expect(section.getByText(/^Revisa el número/)).toBeVisible();
  await expect(whatsapp).toHaveAttribute("aria-invalid", "true");
  await whatsapp.fill("8888 7777");
  await save.click();
  await expect(section.getByText("+506 8888 7777")).toBeVisible();
  // A switch saves at once, without closing the editor of another row.
  await section.getByRole("button", { name: "Agregar Teléfono para urgencias" }).click();
  await urgent.fill("2222");
  await section.getByRole("switch", { name: "Pedidos por WhatsApp" }).click();
  await expect(section.getByRole("switch", { name: "Pedidos por WhatsApp" })).toBeChecked();
  await expect(saved).toBeVisible();
  await expect(urgent).toHaveValue("2222");
  await section.getByRole("button", { name: "Cancelar" }).click();

  // Someone else saves meanwhile: the page says so and keeps what the host typed.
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
  await section.getByRole("button", { name: "Agregar Teléfono para urgencias" }).click();
  await expect(
    section.getByText(/tus huéspedes ven ahí el número de WhatsApp, aunque no recibas pedidos/),
  ).toBeVisible();
  await urgent.fill("8888 5555");
  await save.click();
  await expect(section.getByText(/^Alguien más guardó cambios mientras editabas\./)).toBeVisible();
  await expect(urgent).toHaveValue("8888 5555");
  await expect(section.getByText("+506 8888 6666")).toBeVisible();

  // Saving again goes through, and the other person's number stays.
  await save.click();
  await expect(saved).toBeVisible();
  const read = async () => (await page.request.get(contact)).json();
  expect(await read()).toMatchObject({ whatsappNumber: "50688886666", urgentPhone: "50688885555" });

  // A channel left without its value turns off.
  await section.getByRole("button", { name: "Cambiar Pedidos por WhatsApp" }).click();
  await whatsapp.fill("");
  await save.click();
  await expect(saved).toBeVisible();
  await expect(section.getByRole("switch", { name: "Pedidos por WhatsApp" })).not.toBeChecked();
  expect(await read()).toMatchObject({ whatsappNumber: null, whatsappEnabled: false });
});
