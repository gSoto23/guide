import { expect, test, type Page } from "@playwright/test";
import { addStay, GUIDE_URL, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 040 Part I (US7, US8): the house's TV. The host copies the TV link in Compartir; the TV opens
 * it, taps «Usar este televisor» and shows the QR during the stay; a second TV waits for «Conectar
 * otro televisor»; «Quitar» and «Cambiar enlace» end a screen and the old link. The QR's `/t/`
 * page drops its ticket from the address before posting it. Fictional data.
 */
const TV = { width: 1280, height: 720 };

async function tvLink(host: Page): Promise<string> {
  const card = host.locator(".share-tv");
  await card.getByRole("button", { name: "Copiar enlace del televisor" }).click();
  const shown = await card.locator(".share-url code").textContent();
  expect(shown).toMatch(/\/tv\/([0-9a-z]{4}-){3}[0-9a-z]{4}$/);
  return `${GUIDE_URL}/tv/${shown!.split("/tv/")[1]}`;
}

test("a TV shows the stay's QR; others wait for the host (spec 040 US7, US8)", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("tv-screen"));
  const guide = await publishGuide(page);
  await addStay(page, guide, -1, 3);
  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const card = page.locator(".share-tv");
  await expect(card.getByRole("heading", { name: "Pantalla del televisor" })).toBeVisible();
  await expect(card).toContainText("Úsalo solo en el televisor");
  // The house QR and the poster are gone (FR-I10).
  await expect(page.locator("img.share-qr")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /póster/i })).toHaveCount(0);
  const link = await tvLink(page);

  // FR-I02: opening the link pairs nothing; the TV taps «Usar este televisor».
  const first = await browser.newContext({ locale: "es-CR", viewport: TV });
  const tv = await first.newPage();
  await tv.goto(link);
  await expect(tv.getByRole("heading", { name: "Usar este televisor" })).toBeVisible();
  await expect(tv.locator(".tv-card")).toHaveCount(0);
  await tv.getByRole("button", { name: "Usar este televisor" }).click();
  await expect(tv).toHaveURL(link);
  await expect(tv.getByRole("heading", { name: "Escanea para abrir tu guía" })).toBeVisible();
  await expect(tv.locator(".tv-card svg path")).toHaveAttribute("d", /^M[0-9MhVHz ]+$/);
  await expect(tv.locator('meta[http-equiv="refresh"]')).toHaveAttribute("content", "60");

  // FR-I09: the host sees the screen, when it connected and was last seen.
  await page.reload();
  await expect(card.getByRole("heading", { name: "Pantallas conectadas: 1 de 5" })).toBeVisible();
  await expect(card.locator(".share-tv-screen")).toContainText("Televisor");
  await expect(card.locator(".share-tv-screen")).toContainText(/Conectada el .+ · Vista por última vez/);

  // FR-I03: a second TV needs «Conectar otro televisor», and that pairs one.
  const second = await browser.newContext({ locale: "es-CR", viewport: TV });
  const other = await second.newPage();
  await other.goto(link);
  await expect(
    other.getByRole("heading", { name: "Conecta este televisor desde Compartir" }),
  ).toBeVisible();
  await expect(other.getByRole("button", { name: "Usar este televisor" })).toHaveCount(0);
  await card.getByRole("button", { name: "Conectar otro televisor" }).click();
  await expect(card.getByRole("status")).toContainText("Puedes conectar un televisor hasta las");
  await other.reload();
  await other.getByRole("button", { name: "Usar este televisor" }).click();
  await expect(other.locator(".tv-card")).toBeVisible();
  await page.reload();
  await expect(card.getByRole("heading", { name: "Pantallas conectadas: 2 de 5" })).toBeVisible();

  // «Quitar» ends that screen at once.
  await card.getByRole("button", { name: /^Quitar Televisor, conectada el/ }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Quitar" }).click();
  await expect(card.getByRole("heading", { name: "Pantallas conectadas: 1 de 5" })).toBeVisible();
  await other.reload();
  await expect(
    other.getByRole("heading", { name: "Conecta este televisor desde Compartir" }),
  ).toBeVisible();

  // The picture for screens that only load images.
  const picture = await tv.request.get(`${link}.png`);
  expect(picture.status()).toBe(200);
  expect(picture.headers()["content-type"]).toBe("image/png");

  // FR-I04: «Cambiar enlace» ends every screen and the old link.
  await card.getByRole("button", { name: "Cambiar enlace del televisor" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cambiar enlace" }).click();
  await expect(card.getByRole("status")).toContainText("copia el enlace nuevo");
  const fresh = await card.locator(".share-url code").textContent();
  expect(fresh).not.toContain(link.split("/tv/")[1]);
  const gone = await tv.goto(link);
  expect(gone?.status()).toBe(404);
  await first.close();
  await second.close();
});

test("the QR's page takes its ticket out of the address before posting it (FR-I05)", async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const phone = await context.newPage();
  const posted: string[] = [];
  phone.on("request", (request) => {
    if (request.url().endsWith("/api/v1/guest/tv-tickets")) posted.push(request.postData() ?? "");
  });
  const ticket = "A".repeat(92);
  await phone.goto(`${GUIDE_URL}/t/${ticket}`);
  await expect(phone).toHaveURL(/\/g\/unavailable\/es$/);
  expect(posted).toEqual([JSON.stringify({ ticket })]);
  await phone.goBack();
  expect(phone.url()).not.toContain(ticket);
  await context.close();
});
