import { expect, test, type APIResponse, type Page } from "@playwright/test";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 003 US7 (quickstart 8, T114): a Checkout shared block published to two published guides
 * gives each a new version and shows as "Shared"; an override keeps its own copy and learns that
 * the shared version changed after the next publish; excluding removes the block from a draft.
 * Spec 025 removed the Shared content pages, so the block is written and published through the
 * API (spec 032 brings its new UI); the section editor's shared-blocks panel still overrides and
 * excludes it. All data is fictional.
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

async function json<T>(response: APIResponse): Promise<T> {
  expect(response.ok(), `${response.url()} → ${response.status()} ${await response.text()}`).toBe(
    true,
  );
  return (await response.json()) as T;
}

const paragraph = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** Adds a Spanish text item to a shared block and publishes it; returns the new revision. */
async function publishText(
  page: Page,
  block: string,
  revision: number,
  text: string,
): Promise<{ revision: number; guidesToUpdate: number }> {
  const view = await json<{ revision: number }>(
    await page.request.post(`${block}/items`, {
      data: { revision, kind: "text", language: "es", doc: paragraph(text) },
    }),
  );
  const published = await json<{ guidesToUpdate: number }>(
    await page.request.post(`${block}/publish`, { data: {} }),
  );
  return { revision: view.revision, guidesToUpdate: published.guidesToUpdate };
}

/** Creates a blank property and publishes its guide; returns the guide's URL. */
async function publishedProperty(page: Page, name: string, city: string): Promise<string> {
  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: /Empezar desde cero/ }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill(name);
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 111", city);
  await placePin(page, city);
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: "Abrir la guía" }).click();
  await expect(page.getByRole("heading", { name: `Guía de ${name}` })).toBeVisible();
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
    await expect(
      page.getByRole("listitem").filter({ hasText: `Versión ${number}` }),
    ).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

async function openCheckout(page: Page, guideUrl: string) {
  await page.goto(guideUrl);
  await page.getByRole("link", { name: "Salida", exact: true }).click();
}

test("quickstart 8: shared content, override, and exclude", async ({ page }) => {
  test.setTimeout(300_000);
  page.on("dialog", (dialog) => void dialog.accept());
  await signIn(page, uniqueEmail("guide-us7"));
  const north = await publishedProperty(page, "Casa Norte", "Liberia");
  const south = await publishedProperty(page, "Casa Sur", "Golfito");

  // A Checkout block, published to both guides (FR-058, FR-060).
  const me = await json<{ lastWorkspaceId: string }>(await page.request.get("/api/v1/me"));
  const blocks = `/api/v1/workspaces/${me.lastWorkspaceId}/shared-blocks`;
  const created = await json<{ id: string; revision: number }>(
    await page.request.post(blocks, { data: { sectionKind: "checkout", name: "Pasos de salida" } }),
  );
  const block = `${blocks}/${created.id}`;
  const first = await publishText(page, block, created.revision, "Dejen las llaves en la mesa.");
  expect(first.guidesToUpdate).toBe(2);

  for (const guideUrl of [north, south]) {
    await expectVersion(page, guideUrl, 2);
    await openCheckout(page, guideUrl);
    await expect(page.getByText("Compartido: Pasos de salida").first()).toBeVisible();
    await expect(page.getByText("Dejen las llaves en la mesa.")).toBeVisible();
  }

  // An override keeps its own copy (FR-059).
  await page.getByRole("button", { name: "Sobrescribir para esta propiedad" }).click();
  await expect(page.getByText("Usas una copia propia de «Pasos de salida».")).toBeVisible();

  // The block changes and is published again: only the inheriting guide changes (FR-061).
  const second = await publishText(page, block, first.revision, "Apaguen el aire acondicionado.");
  expect(second.guidesToUpdate).toBe(1);
  await expectVersion(page, north, 3);
  await openCheckout(page, south);
  await expect(page.getByText("La versión compartida cambió desde que hiciste tu copia.")).toBeVisible();
  await expect(page.getByText("Apaguen el aire acondicionado.")).toHaveCount(0);

  // Excluding removes the block from the first guide's draft.
  await openCheckout(page, north);
  await expect(page.getByText("Apaguen el aire acondicionado.")).toBeVisible();
  await page.getByRole("button", { name: "Excluir de esta propiedad" }).click();
  await expect(page.getByText("Excluiste «Pasos de salida» de esta propiedad.")).toBeVisible();
  await expect(page.getByText("Apaguen el aire acondicionado.")).toHaveCount(0);
});
