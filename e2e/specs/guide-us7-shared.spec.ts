import { expect, test, type Page } from "@playwright/test";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 003 US7 (quickstart 8, T114) in the spec 032b builder (US3): the host shares a house's
 * Checkout block with another house from the block itself; publishing the first guide also
 * publishes the block in the second, which gets a new version; the second house then makes its
 * own copy, and later changes from the first house no longer reach it. All data is fictional.
 */
function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function signIn(page: Page, email: string) {
  await page.goto("/es/sign-in");
  await page.getByLabel("Tu email").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);
}

/** Creates a blank property and publishes its guide; returns the guide's URL. */
async function publishedProperty(page: Page, name: string, city: string): Promise<string> {
  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill(name);
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 111", city);
  await placePin(page, city);
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: "Abrir la guía" }).click();
  await expect(page.getByRole("heading", { name: `${name} · Guía` })).toBeVisible();
  const url = page.url();
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await page.getByRole("button", { name: "Publicar ahora" }).click();
  await expect(page.getByText("Publicaste la versión 1.")).toBeVisible();
  return url;
}

/** Waits for the fan-out job to give a guide its new version. */
async function expectVersion(page: Page, guideUrl: string, number: number) {
  await expect(async () => {
    await page.goto(`${guideUrl}/versions`);
    await expect(page.getByRole("listitem").filter({ hasText: `Versión ${number}` })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 60_000 });
}

async function openCheckout(page: Page, guideUrl: string) {
  await page.goto(guideUrl);
  await page.getByRole("link", { name: /^Salida/ }).click();
}

/** Adds a text to the house's Checkout block and waits for it to save. */
async function addCheckoutText(page: Page, guideUrl: string, text: string) {
  await openCheckout(page, guideUrl);
  await page
    .getByRole("group", { name: "Agregar al bloque" })
    .getByRole("button", { name: "Texto", exact: true })
    .click();
  const editor = page.getByRole("textbox", { name: "Escribe para tus huéspedes…" }).last();
  await editor.click();
  await editor.pressSequentially(text);
  await expect(page.getByText("Guardando…")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByText(/^Sin guardar/)).toHaveCount(0);
}

async function publish(page: Page, guideUrl: string, number: number) {
  await page.goto(guideUrl);
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await page.getByRole("button", { name: "Publicar ahora" }).click();
  await expect(page.getByText(`Publicaste la versión ${number}.`)).toBeVisible();
}

test("quickstart 8: share a block, publish it in both houses, and keep a copy", async ({
  page,
}) => {
  test.setTimeout(300_000);
  page.on("dialog", (dialog) => void dialog.accept());
  await signIn(page, uniqueEmail("guide-us7"));
  const north = await publishedProperty(page, "Casa Norte", "Liberia");
  const south = await publishedProperty(page, "Casa Sur", "Golfito");

  // North writes its checkout steps and shares the block with Sur (FR-011, FR-012).
  await addCheckoutText(page, north, "Dejen las llaves en la mesa.");
  await page.getByRole("switch", { name: "Compartir con otras propiedades" }).check();
  const houses = page.getByRole("group", { name: "Casas" });
  await expect(houses.getByLabel("Casa Norte (esta casa)")).toBeDisabled();
  await houses.getByLabel("Casa Sur", { exact: true }).check();
  await page.getByRole("button", { name: "Compartir", exact: true }).click();
  await expect(page.getByText(/^Compartido con 2 casas/)).toBeVisible();
  await expect(page.getByText("Dejen las llaves en la mesa.")).toBeVisible();

  // Publishing North also publishes the block in Sur, which gets a new version (FR-013).
  await page.goto(north);
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Publicar la guía" });
  await expect(dialog.getByText(/^«.+» también se publica en Casa Sur\.$/)).toBeVisible();
  await dialog.getByRole("button", { name: "Publicar ahora" }).click();
  await expect(page.getByText("Publicaste la versión 2.")).toBeVisible();
  await expectVersion(page, south, 2);
  await openCheckout(page, south);
  await expect(page.getByText("Dejen las llaves en la mesa.")).toBeVisible();
  await expect(page.getByText(/^Compartido con 2 casas/)).toBeVisible();

  // Sur keeps its own copy (FR-014): North's later changes no longer reach it.
  await page.getByRole("button", { name: "Hacer una copia solo para esta casa" }).click();
  await expect(page.getByText(/^Esta casa usa su propia copia de «.+»\.$/)).toBeVisible();
  await addCheckoutText(page, north, "Apaguen el aire acondicionado.");
  await publish(page, north, 3);
  await openCheckout(page, south);
  await expect(page.getByText("Dejen las llaves en la mesa.")).toBeVisible();
  await expect(page.getByText("Apaguen el aire acondicionado.")).toHaveCount(0);
});
