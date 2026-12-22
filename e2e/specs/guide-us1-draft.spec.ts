import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 003 US1 on a phone viewport (quickstart 1 and 2, T045), in the spec 032b builder: a
 * blank house reads its listing into the guide, with content placed and labeled by source; the
 * owner edits text, adds a photo, approves, hides a block, and adds one of their own; pasted markup
 * never runs. All data is fictional.
 */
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

const LISTING = [
  "Casa Colibrí frente al mar",
  "",
  "Casa luminosa a dos cuadras de la playa.",
  "Parqueo para un carro frente a la casa.",
  "Supermercado a 300 metros.",
  "Entrada a las 3 pm, salida a las 11 am. Máximo 4 huéspedes.",
  "",
  "Reglas de la casa",
  "No se permiten fiestas. Silencio después de las 10 pm.",
  "",
  "Comodidades",
  "Wi-Fi",
  "Piscina",
].join("\n");

const ENTRANCE = readFileSync(
  new URL("../../apps/sandbox/test/fixtures/media/entrance-gps.jpg", import.meta.url),
);

test("quickstart 1 and 2: the draft from listing text, editing, media, approval, and sections", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const page = await newPage(browser);
  await page.goto("/es/sign-in");
  await signInWithEmail(page, uniqueEmail("guide-us1"));
  await expect(page).toHaveURL(/\/es\/onboarding/);

  // A blank house; its guide reads the listing (spec 032b US4, fake model).
  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Colibrí frente al mar");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 123", "Sámara");
  await placePin(page, "Sámara");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(
    page.getByRole("heading", { name: "Casa Colibrí frente al mar", exact: true }),
  ).toBeVisible();

  // The builder: «Bienvenida y check-in» first, then the standard blocks (FR-001).
  await page.getByRole("link", { name: "Guía", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Casa Colibrí frente al mar · Guía" }),
  ).toBeVisible();
  await expect(page.getByText(/^\d+\s% completa$/)).toBeVisible();
  for (const name of ["Bienvenida y check-in", "Wi-Fi", "Normas de la casa", "Salida"]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  }

  await page.getByRole("link", { name: /^Normas de la casa/ }).click();
  await page.getByRole("button", { name: "Leer el anuncio ›" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("textbox", { name: "Texto del anuncio" }).fill(LISTING);
  await sheet.getByRole("button", { name: "Leer mi anuncio" }).click();
  await expect(sheet.getByRole("heading", { name: "Revisa tu anuncio" })).toBeVisible({
    timeout: 60_000,
  });
  await sheet.getByRole("button", { name: "Llenar la guía" }).click();
  await expect(page.getByText(/^Leímos el anuncio/)).toBeVisible();
  await expect(page.getByText("Preparando el borrador desde tu anuncio…")).toHaveCount(0, {
    timeout: 60_000,
  });

  // Content placed and labeled by source, approved in one go (FR-004, FR-005).
  await page.getByRole("link", { name: "Bloques", exact: true }).click();
  await page.getByRole("link", { name: /^Parqueo y transporte/ }).click();
  await expect(page.getByText("De tu anuncio · Por revisar").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Aprobar todo" }).click();
  await expect(page.getByText("De tu anuncio · Por revisar")).toHaveCount(0);

  // Text, saved by itself after typing stops (FR-008, FR-011).
  await page.getByRole("link", { name: "Bloques", exact: true }).click();
  await page.getByRole("link", { name: /^Electrodomésticos y cómo usarlos/ }).click();
  const addToBlock = page.getByRole("group", { name: "Agregar al bloque" });
  // Spec 036a FR-024: an even grid, two columns on a phone and one row at 1440 px.
  await expect(addToBlock.locator(".button")).toHaveCount(5);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await addToBlock
      .locator(".button")
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
    const widths = boxes.map((box) => box.width);
    expect(Math.max(...widths) - Math.min(...widths), `equal widths at ${width}px`).toBeLessThan(1);
    const rows = new Set(boxes.map((box) => Math.round(box.y))).size;
    expect(rows, `rows at ${width}px`).toBe(width === 390 ? Math.ceil(boxes.length / 2) : 1);
  }
  // Spec 041 FR-025: wide, each block's drag handle centers on its row's photo and title.
  const offsets = await page.locator(".block-row:has(.drag-handle)").evaluateAll((rows) =>
    rows.map((row) => {
      const middle = (element: Element) => {
        const box = element.getBoundingClientRect();
        return box.top + box.height / 2;
      };
      const handle = middle(row.querySelector(".drag-handle")!);
      return Math.abs(handle - middle(row.querySelector(".block-thumb")!));
    }),
  );
  expect(offsets.length).toBeGreaterThan(0);
  expect(Math.max(...offsets), "handle off its row's center at 1440 px").toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 412, height: 839 });
  await addToBlock.getByRole("button", { name: "Texto", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Escribe para tus huéspedes…" });
  await editor.click();
  await editor.pressSequentially("El aire acondicionado se enciende con el control remoto.");
  await expect(page.getByText("Guardando…")).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await expect(
    page.getByText("El aire acondicionado se enciende con el control remoto."),
  ).toBeVisible();
  // Spec 036a US5: on a phone the text toolbar is one sideways row that never widens the page.
  await expect(page.locator(".guide-editor-toolbar").first()).toBeVisible();
  const [pageWidth, viewWidth] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(pageWidth, "no sideways scroll with the text toolbar").toBeLessThanOrEqual(viewWidth);

  // A photo, cleaned by the worker before it shows (FR-009, AC-SEC-010).
  await addToBlock.locator('input[type="file"][accept="image/*"]').setInputFiles({
    name: "entrada.jpg",
    mimeType: "image/jpeg",
    buffer: ENTRANCE,
  });
  await expect(page.locator(".content-list figure img")).toBeVisible({ timeout: 90_000 });

  // A pasted script never runs or stays (AC-SEC-008).
  let alerted = false;
  page.on("dialog", async (dialog) => {
    if (dialog.message() === "1") alerted = true;
    await dialog.dismiss();
  });
  await addToBlock.getByRole("button", { name: "Texto", exact: true }).click();
  const second = page.getByRole("textbox", { name: "Escribe para tus huéspedes…" }).last();
  await second.click();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<p>Hola <img src=x onerror="alert(1)"><script>alert(1)</script></p>',
    );
    document.activeElement?.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  });
  await expect(page.getByText("Guardando…")).toHaveCount(0, { timeout: 10_000 });
  expect(alerted).toBe(false);
  await expect(page.locator(".guide-editor-content img")).toHaveCount(0);

  // Hide a standard block; add one of the host's own (FR-002).
  await page.getByRole("link", { name: "Bloques", exact: true }).click();
  await page.getByRole("link", { name: /^Parqueo y transporte/ }).click();
  await page.getByRole("button", { name: "Ocultar bloque" }).click();
  await expect(page.getByText(/^Este bloque está oculto/)).toBeVisible();
  await page.getByRole("link", { name: "Bloques", exact: true }).click();
  await page.getByRole("button", { name: "+ Agregar bloque" }).click();
  await page.getByLabel("Nombre del bloque").fill("Piscina");
  await page.getByRole("button", { name: "Crear" }).click();
  // The new block opens; the list then shows it last.
  await expect(page.getByRole("heading", { name: "Piscina", level: 2 })).toBeVisible();
  await page.getByRole("link", { name: "Bloques", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Piscina/ })).toBeVisible();
});
