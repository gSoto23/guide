import { expect, test, type Page } from "@playwright/test";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";
import { pdf } from "../helpers/pdf";

/**
 * Feature 003 US6 (quickstart 7, T107), with the fake model, in the spec 032b builder's «Leer un
 * manual» sheet: a PDF manual is read, deleted, and turned into a suggestion labeled with the file
 * name in Appliances; it is accepted, and another
 * discarded. An encrypted PDF is rejected with its reason, and a file that is not an image never
 * leaves the device. Scanned PDFs (behind their flag) and photos read for text are covered by the
 * sandbox and worker tests. Every PDF is built by the test from synthetic text.
 */
function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function signIn(page: Page, email: string) {
  await page.goto("/es/sign-in");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);
}

test("quickstart 7: a manual becomes suggestions; bad files are refused", async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("guide-us6"));

  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Manatí");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 987", "Cahuita");
  await placePin(page, "Cahuita");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Manatí", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Guía", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Casa Manatí · Guía" })).toBeVisible();
  await page.getByRole("link", { name: /^Electrodomésticos y cómo usarlos/ }).click();
  await page.getByRole("button", { name: "Leer un manual ›" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Leer un manual" })).toBeVisible();
  await expect(sheet.getByText(/No subas fotos de códigos ni contraseñas/)).toBeVisible();

  // A manual and an encrypted PDF.
  await sheet.locator('input[type="file"][multiple]').setInputFiles([
    {
      name: "manual-lavadora.pdf",
      mimeType: "application/pdf",
      buffer: pdf(["La lavadora usa el programa corto para las toallas de playa."]),
    },
    {
      name: "manual-con-clave.pdf",
      mimeType: "application/pdf",
      buffer: pdf(["Contenido protegido."], true),
    },
  ]);
  const manual = sheet.getByRole("listitem").filter({ hasText: "manual-lavadora.pdf" });
  await expect(manual.getByText(/Listo: 1 sugerencia por revisar/)).toBeVisible({
    timeout: 90_000,
  });
  await expect(manual.getByText("Electrodomésticos y cómo usarlos")).toBeVisible();
  await expect(manual.getByText(/programa corto para las toallas/)).toBeVisible();
  const locked = sheet.getByRole("listitem").filter({ hasText: "manual-con-clave.pdf" });
  await expect(locked.getByText(/El PDF tiene contraseña/)).toBeVisible({ timeout: 90_000 });

  // Accept the suggestion: it leaves the list and stays in the block, reviewed.
  await manual.getByRole("button", { name: "Aceptar" }).click();
  await expect(manual.getByText(/^Listo$/)).toBeVisible();
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await page.reload();
  await expect(
    page.locator(".content-list").getByText(/programa corto para las toallas/),
  ).toBeVisible();
  await expect(page.getByText(/De manual-lavadora\.pdf|Revisado/).first()).toBeVisible();

  // A second manual: its suggestion is discarded.
  await page.getByRole("button", { name: "Leer un manual ›" }).click();
  await sheet.locator('input[type="file"][multiple]').setInputFiles({
    name: "manual-secadora.pdf",
    mimeType: "application/pdf",
    buffer: pdf(["La secadora se limpia quitando el filtro de pelusa después de cada uso."]),
  });
  const dryer = sheet.getByRole("listitem").filter({ hasText: "manual-secadora.pdf" });
  await expect(dryer.getByText(/Listo: 1 sugerencia por revisar/)).toBeVisible({ timeout: 90_000 });
  await dryer.getByRole("button", { name: "Descartar" }).click();
  await expect(dryer.getByText(/^Listo$/)).toBeVisible();
  await expect(page.getByText(/filtro de pelusa/)).toHaveCount(0);

  // A file that is not an image never leaves the device (AC-SEC-009).
  await sheet.locator('input[type="file"][multiple]').setInputFiles({
    name: "foto-falsa.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.concat([Buffer.from("PK\u0003\u0004"), Buffer.alloc(64)]),
  });
  await expect(page.getByText(/No pudimos abrir la foto foto-falsa.jpg/)).toBeVisible();
  await expect(sheet.getByRole("listitem").filter({ hasText: "foto-falsa.jpg" })).toHaveCount(0);
});
