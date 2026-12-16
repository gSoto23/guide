import { expect, test, type Browser, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 002 US6 on a phone viewport (quickstart 11, T115): remove a property with a stay after
 * the typed name, with its upcoming stay shown first, and restore it from the removed list. All
 * data is fictional.
 */
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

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

test("quickstart 11: remove with the typed name, and restore", async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await newPage(browser);
  await page.goto("/es/sign-in");
  await signInWithEmail(page, uniqueEmail("us6-owner"));
  await expect(page).toHaveURL(/\/es\/onboarding/);

  // A property with an upcoming stay added by hand.
  await page.goto("/es/properties/new/blank");
  await page.getByLabel(/^Nombre de la propiedad/).fill("Torre Mar 4B");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 123", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Torre Mar 4B" })).toBeVisible();
  const houseUrl = page.url();
  const tabs = page.getByRole("navigation", { name: "Secciones de la propiedad" });
  await tabs.getByRole("link", { name: "Calendario" }).click();
  await page.getByRole("button", { name: "Agregar una estadía a mano" }).click();
  await page.getByLabel(/^Fecha de entrada/).fill(day(5));
  await page.getByLabel(/^Fecha de salida/).fill(day(8));
  await page.getByLabel("Cantidad de huéspedes").fill("2");
  await page.getByRole("button", { name: "Agregar estadía" }).click();
  await expect(page.getByText("Estadía agregada.")).toBeVisible();

  // Removing asks for the typed name and shows the upcoming stay first (FR-044); since spec
  // 032a it sits in the house's «Ajustes» tab.
  await page.goto(houseUrl);
  await tabs.getByRole("link", { name: "Ajustes" }).click();
  await page.getByRole("button", { name: "Eliminar propiedad" }).click();
  const zone = page.getByRole("region", { name: "Eliminar esta propiedad" });
  await expect(zone.getByText("Tiene 1 estadía próxima:")).toBeVisible();
  const remove = zone.getByRole("button", { name: "Eliminar", exact: true });
  await expect(remove).toBeDisabled();
  await zone.getByLabel("Escribe «Torre Mar 4B» para confirmar").fill("Torre Mar");
  await expect(remove).toBeDisabled();
  await zone.getByLabel("Escribe «Torre Mar 4B» para confirmar").fill("Torre Mar 4B");
  await remove.click();

  // It waits 30 days in the removed list, and no longer counts toward the plan (FR-045).
  await expect(page).toHaveURL(/\/es\/properties\?view=removed/);
  await expect(page.getByRole("heading", { name: "Propiedades eliminadas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Torre Mar 4B" })).toBeVisible();
  await expect(page.getByText(/^Se borra en (29|30) días$/)).toBeVisible();
  await page.getByRole("button", { name: "Restaurar" }).click();
  await expect(page.getByText("Restauraste «Torre Mar 4B».")).toBeVisible();
  await expect(page.getByText("No tienes propiedades eliminadas.")).toBeVisible();

  await page.goto("/es/properties");
  await expect(page.getByText("Propiedades Free: 1 de 2")).toBeVisible();
  await expect(page.getByRole("link", { name: /Torre Mar 4B/ })).toHaveCount(1);
});
