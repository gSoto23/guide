import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";
import { pdf } from "../helpers/pdf";

/**
 * Spec 026 US4 in the block editor (FR-009, FR-019, research R14): «Pasos» saves a step
 * and, when it holds a code, warns on that first save (US4 scenario 4); the step edits in place;
 * «Documento» adds a document titled from its file name, which the host renames. The PDF is
 * built by the test from synthetic text.
 */
test("block editor: a new step warns about a code at once, steps edit, a PDF becomes a document", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page, uniqueEmail("guide-steps"));
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const properties = `/api/v1/workspaces/${me.lastWorkspaceId}/properties`;
  const created = await page.request.post(properties, {
    data: {
      name: "Casa Pasos",
      addressLine1: "Calle Ficticia 9",
      city: "Liberia",
      country: "CR",
      pin: { latitude: 9.92, longitude: -84.05 },
      timeZone: "America/Costa_Rica",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 2,
      guideLanguages: ["es", "en"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const view = (await (await page.request.get(`${properties}/${id}/guide`)).json()) as {
    sections: { id: string; kind: string }[];
  };
  const arrival = view.sections.find((section) => section.kind === "arrival");
  expect(arrival).toBeDefined();
  await page.goto(`/es/properties/${id}/guide/sections/${arrival!.id}`);

  // A new step with a code: the warning shows on its first save (B5).
  await page
    .getByRole("group", { name: "Agregar al bloque" })
    .getByRole("button", { name: "Pasos", exact: true })
    .click();
  await page.getByLabel("Título del paso").fill("Abre el portón");
  await page.getByLabel("Detalle (opcional)").fill("El código del portón es 4821.");
  await page.getByRole("button", { name: "Guardar paso" }).click();
  const step = page.getByRole("listitem").filter({ hasText: "Abre el portón" });
  await expect(step.getByText("El código del portón es 4821.")).toBeVisible();
  await expect(step.getByText(/Esto parece un código o una contraseña/)).toBeVisible();
  await expect(page.getByLabel("Título del paso")).toHaveCount(0);
  await step.getByRole("button", { name: "Dejar como texto" }).click();
  await expect(step.getByText(/Esto parece un código/)).toHaveCount(0);

  // The step edits in place.
  await step.getByRole("button", { name: "Editar" }).click();
  await page.getByLabel("Título del paso").fill("Abre el portón verde");
  await page.getByLabel("Detalle (opcional)").fill("Empuja fuerte al final.");
  await page.getByRole("button", { name: "Guardar paso" }).click();
  const edited = page.getByRole("listitem").filter({ hasText: "Abre el portón verde" });
  await expect(edited.getByText("Empuja fuerte al final.")).toBeVisible();
  await expect(edited.getByText(/Esto parece un código/)).toHaveCount(0);

  // «Documento»: checked by the worker, then a document titled from the file's name.
  await page
    .locator('input[type="file"][accept="application/pdf"]')
    .setInputFiles({
      name: "Reglas de la piscina.pdf",
      mimeType: "application/pdf",
      buffer: pdf(["La piscina abre de 8:00 a 20:00.", "Dúchate antes de entrar."]),
    });
  const title = page.getByLabel("Título del documento");
  await expect(title).toHaveValue("Reglas de la piscina", { timeout: 120_000 });
  const documentItem = page.getByRole("listitem").filter({ has: title });
  await expect(documentItem.getByText(/^PDF · \d/)).toBeVisible();
  await expect(documentItem.getByRole("link", { name: "Abrir" })).toHaveAttribute(
    "href",
    /^(https?:)?\/.+/,
  );

  await title.fill("Horario de la piscina");
  const renamed = page.waitForResponse(
    (response) => response.request().method() === "PATCH" && /\/guide\/items\//.test(response.url()),
  );
  await title.blur();
  expect((await renamed).ok()).toBe(true);
  await page.reload();
  await expect(page.getByLabel("Título del documento")).toHaveValue("Horario de la piscina");
  await expect(
    page.getByRole("listitem").filter({ hasText: "Abre el portón verde" }),
  ).toBeVisible();
});
