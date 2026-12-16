import { expect, test, type Browser, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 002 US2 on a phone viewport with the fake model (LLM_MODE=fake, T053), in the spec
 * 032b builder's «Leer el anuncio» sheet: a URL alone asks for text, a pasted code is removed
 * before the AI, the review labels each part "From your listing" until the host edits it, and the
 * house keeps those labels. All data is fictional.
 */
const LISTING = [
  "Casa Colibrí frente al mar",
  "",
  "Casa de dos habitaciones a 50 metros de la playa en Sámara. Terraza con hamacas.",
  "Entrada a las 3 pm, salida a las 11 am. Máximo 4 huéspedes.",
  "Código de la puerta: 3907",
  "",
  "Reglas de la casa",
  "No fumar adentro. Silencio después de las 10 pm.",
  "",
  "Comodidades",
  "Wi-Fi",
  "Aire acondicionado",
  "Lavadora",
].join("\n");

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  return context.newPage();
}

async function signInWithEmail(page: Page, email: string) {
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("quickstart 4 to 6: paste a listing, review it, and fill the guide", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const page = await newPage(browser);
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname !== "localhost") outside.push(url.hostname);
  });
  await page.goto("/es/sign-in");
  await signInWithEmail(page, uniqueEmail("us2-owner"));
  await expect(page).toHaveURL(/\/es\/onboarding/);

  // Spec 032b: a house starts by hand; its guide reads the listing from «Ayuda con IA».
  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Colibrí frente al mar");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 123", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Colibrí frente al mar", level: 1 })).toBeVisible();
  const propertyUrl = page.url();
  await page.getByRole("link", { name: "Guía", exact: true }).click();
  await page.getByRole("link", { name: /^Normas de la casa/ }).click();
  await page.getByRole("button", { name: "Leer el anuncio ›" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Leer el anuncio" })).toBeVisible();
  await expect(sheet.getByText(/No incluyas códigos de puerta/)).toBeVisible();

  // A URL alone is never opened: the host is asked for the text (FR-011).
  const box = sheet.getByRole("textbox", { name: "Texto del anuncio" });
  await box.fill("https://www.airbnb.com/rooms/12345678");
  await sheet.getByRole("button", { name: "Leer mi anuncio" }).click();
  await expect(sheet.getByText(/No abrimos enlaces/)).toBeVisible();

  // The door code is removed before the AI reads the text, and the host is told (FR-012).
  await box.fill(LISTING);
  await sheet.getByRole("button", { name: "Leer mi anuncio" }).click();
  await expect(sheet.getByText(/Quitamos 1 código de puerta/)).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Revisa tu anuncio" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(sheet.getByText("De tu anuncio")).toHaveCount(4);
  await expect(page.getByText(/3907/)).toHaveCount(0);

  // Editing a part changes its label (US2 scenario 7).
  const description = sheet.getByRole("textbox", { name: "Descripción" });
  await description.fill(`${await description.inputValue()} Ideal para familias.`);
  await expect(sheet.getByText("Editado por ti")).toBeVisible();
  await expect(sheet.getByText("De tu anuncio")).toHaveCount(3);

  // The guide fills as a draft; nothing is published (FR-018).
  await sheet.getByRole("button", { name: "Llenar la guía" }).click();
  await expect(page.getByText(/^Leímos el anuncio/)).toBeVisible();

  // The house keeps each part with its label.
  await page.goto(propertyUrl);
  await expect(page.getByRole("heading", { name: "Contenido del anuncio" })).toBeVisible();
  await expect(page.getByText("Editado por ti")).toBeVisible();
  await expect(page.getByText(/Ideal para familias/)).toBeVisible();
  await page.getByRole("button", { name: "Aprobar" }).first().click();
  await expect(page.getByText("Aprobado")).toBeVisible();
  expect(outside, "requests outside Guidesk").toEqual([]);
});
