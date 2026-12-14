import { expect, test } from "@playwright/test";
import { LOCKBOX, WIFI_PASSWORD, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 032b US2 (FR-023, FR-024): the preview shows the guide as each guest would, and never a code
 * value. The property link says the codes need the stay link; the stay link shows where the codes
 * go; outside a stay, the guest learns when they appear. The test chat answers from the published
 * guide (its replies are covered by chat-us6 and settings-us5). Fake model; fictional data.
 */
test("the preview's three guest views keep the codes hidden", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("guide-preview"));
  const guide = await publishGuide(page);

  await page.goto(`/es/properties/${guide.propertyId}/guide/preview`);
  await expect(page.getByRole("heading", { name: "Casa Colibrí · Vista previa" })).toBeVisible();
  const views = page.getByRole("group", { name: "Ver como" });
  await expect(views.getByRole("link", { name: "Enlace de la propiedad" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.getByText("Los códigos solo se ven con el enlace de estadía.")).toBeVisible();
  await expect(page.getByRole("article")).toContainText("Abre la caja de llaves");

  await views.getByRole("link", { name: "Huésped con enlace de estadía" }).click();
  await expect(page).toHaveURL(/view=stay/);
  await expect(page.getByText(/^Check-in .+ · Salida .+$/)).toBeVisible();

  await views.getByRole("link", { name: "Fuera de una estadía" }).click();
  await expect(page).toHaveURL(/view=outside/);
  await expect(page.getByText("Los códigos se muestran durante la estadía.")).toBeVisible();

  // Staging, 2026-12-14: in English the guest's labels stayed Spanish. The host's screen stays in
  // Spanish; the guide reads as the guest gets it.
  await page.getByRole("group", { name: "Idioma" }).getByRole("link", { name: "Inglés" }).click();
  await expect(page).toHaveURL(/lang=en/);
  const article = page.getByRole("article");
  await expect(article).toHaveAttribute("lang", "en");
  await expect(article.getByRole("heading", { name: "Arrival", exact: true })).toBeVisible();
  await expect(article.getByText("Codes show during the stay.")).toBeVisible();
  await expect(article).not.toContainText("Llegada");
  await expect(page.getByRole("heading", { name: "Casa Colibrí · Vista previa" })).toBeVisible();

  // No view, language or content choice ever shows a code's value.
  for (const view of ["property", "stay", "outside"]) {
    await page.goto(`/es/properties/${guide.propertyId}/guide/preview?view=${view}`);
    await expect(page.getByRole("article")).toBeVisible();
    const text = (await page.locator("main").textContent()) ?? "";
    expect(text, view).not.toContain(LOCKBOX);
    expect(text, view).not.toContain(WIFI_PASSWORD);
  }

  // On a phone, the test chat opens as a sheet beside the preview.
  await page.getByRole("button", { name: "Probar el chat" }).click();
  const chat = page.getByRole("dialog");
  await expect(chat.getByText("Responde con la guía publicada. Nadie recibe nada.")).toBeVisible();
  await expect(chat.getByText(/^Hasta 30 pruebas al día por cuenta\./)).toBeVisible();
  await chat.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
