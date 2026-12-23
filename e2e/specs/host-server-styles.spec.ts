import { expect, test, type APIResponse, type Page } from "@playwright/test";
import { addStay, publishGuide, signIn, uniqueEmail, type PublishedGuide } from "../helpers/guest";
import { drawnPhoto } from "../helpers/photo";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 042 on a direct load: Inicio, Propiedades, «Agregar propiedad» and the guide editor arrive
 * drawn by the server, and the production CSP (`style-src` with a nonce and no 'unsafe-inline', as
 * `next start` sends it here) refuses every style attribute in that HTML; hydration does not put
 * them back. A navigation inside the app sets styles through the CSSOM, which the CSP allows, so
 * only a page loaded or reloaded directly shows it. Loaded directly at 1280 px, with three stays in
 * the 14 days (two sharing a changeover day, one overlapping both) and a first block whose photo
 * and step photo are wider than the window, before and after publishing them, each page arrives
 * with no style attribute, the browser refuses no style, nothing scrolls sideways, and each bar sits
 * under its days.
 */
const paragraphs = (...lines: string[]) => ({
  type: "doc",
  content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});

async function json<T>(response: APIResponse): Promise<T> {
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as T;
}

/** A photo 1600 px wide in the guide's media, once the worker has prepared it. */
async function guidePhoto(page: Page, guide: PublishedGuide, fileName: string): Promise<string> {
  const buffer = await drawnPhoto(page, 1600);
  const created = await json<{
    mediaId: string;
    upload: { url: string; fields: Record<string, string> };
  }>(
    await page.request.post(`${guide.base}/guide/media`, {
      data: { kind: "image", contentType: "image/jpeg", size: buffer.length, fileName },
    }),
  );
  const uploaded = await page.request.post(created.upload.url, {
    multipart: { ...created.upload.fields, file: { name: fileName, mimeType: "image/jpeg", buffer } },
  });
  expect(uploaded.ok(), await uploaded.text()).toBe(true);
  const media = `${guide.base}/guide/media/${created.mediaId}`;
  await json(await page.request.post(`${media}/complete`));
  await expect
    .poll(async () => (await json<{ status: string }>(await page.request.get(media))).status, {
      timeout: 90_000,
    })
    .toBe("ready");
  return created.mediaId;
}

/** «Bienvenida y check-in», the block the editor opens with, and its current revision. */
async function arrival(page: Page, guide: PublishedGuide) {
  const view = await json<{ sections: { id: string; kind: string; revision: number }[] }>(
    await page.request.get(`${guide.base}/guide`),
  );
  return view.sections.find((section) => section.kind === "arrival")!;
}

async function addToArrival(page: Page, guide: PublishedGuide, body: object): Promise<string> {
  const block = await arrival(page, guide);
  const written = await json<{ item: { id: string } }>(
    await page.request.post(`${guide.base}/guide/sections/${block.id}/items`, {
      data: { revision: block.revision, language: "es", ...body },
    }),
  );
  return written.item.id;
}

async function publish(page: Page, guide: PublishedGuide): Promise<void> {
  const check = await json<{ revisionHash: string }>(
    await page.request.get(`${guide.base}/guide/publish-check`),
  );
  await json(
    await page.request.post(`${guide.base}/guide/publish`, {
      data: { expectedRevisionHash: check.revisionHash },
    }),
  );
}

/**
 * Loads `path` as a reload does: the server's HTML carries no style attribute, the browser refuses
 * no style, and the page is no wider than the window.
 */
async function loadDirectly(page: Page, path: string): Promise<void> {
  const html = await (await page.request.get(path)).text();
  // Each attribute with the markup before it, to show which element carried it.
  const attributes = [...html.matchAll(/\sstyle="[^"]*"/g)].map((found) =>
    html.slice(Math.max(0, found.index - 80), found.index + found[0].length),
  );
  expect(attributes, `${path}: style attributes`).toEqual([]);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const refused = await page.evaluate(
    () => (window as unknown as { refusedStyles: string[] }).refusedStyles,
  );
  expect(refused, `${path}: styles the CSP refused`).toEqual([]);
  const { wide, window } = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth,
    window: document.documentElement.clientWidth,
  }));
  expect(wide, `${path}: scrolls sideways`).toBeLessThanOrEqual(window);
}

test("the four pages drawn by the server keep their layout on a direct load", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({
    baseURL: PORTAL_URL,
    locale: "es-CR",
    viewport: { width: 1280, height: 800 },
  });
  // Every style the CSP refuses, from the first byte of each document.
  await context.addInitScript(() => {
    const refused: string[] = [];
    (window as unknown as { refusedStyles: string[] }).refusedStyles = refused;
    document.addEventListener("securitypolicyviolation", (event) => {
      if (event.effectiveDirective.startsWith("style-src")) {
        refused.push(`${event.effectiveDirective}: ${event.sample || event.blockedURI}`);
      }
    });
  });
  const page = await context.newPage();
  const name = `Casa Estilos ${Date.now().toString().slice(-6)}`;
  await signIn(page, uniqueEmail("server-styles"));
  const guide = await publishGuide(page, { name });
  // Today for three nights, then a guest on its departure day, and one over both.
  await addStay(page, guide, 0, 3);
  await addStay(page, guide, 3, 2);
  await addStay(page, guide, 1, 3);
  await addToArrival(page, guide, {
    kind: "image",
    mediaId: await guidePhoto(page, guide, "entrada.jpg"),
    doc: paragraphs("La entrada"),
  });
  const step = await addToArrival(page, guide, {
    kind: "step",
    doc: paragraphs("La puerta azul", "Al fondo del jardín"),
  });
  const stepPhoto = await guidePhoto(page, guide, "puerta.jpg");
  const block = await arrival(page, guide);
  await json(
    await page.request.patch(`${guide.base}/guide/items/${step}`, {
      data: { revision: block.revision, language: "es", mediaId: stepPhoto },
    }),
  );

  const editor = `/es/properties/${guide.propertyId}/guide`;
  for (const path of ["/es/home", "/es/properties", "/es/properties/new", editor]) {
    await loadDirectly(page, path);
  }

  // The editor drew both photos in its first block, each within its card.
  await page.goto(editor);
  const state = page.locator(".builder-header .page-header-help");
  await expect(state).toContainText("cambios sin publicar");
  const photos = page.locator(".content-item .content-item-media");
  await expect(photos).toHaveCount(2);
  for (const photo of await photos.all()) {
    const card = photo.locator(
      "xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' content-item ')][1]",
    );
    const [drawn, around] = await Promise.all([photo.boundingBox(), card.boundingBox()]);
    expect(drawn!.x + drawn!.width).toBeLessThanOrEqual(around!.x + around!.width);
  }
  // And published, with nothing left to publish.
  await publish(page, guide);
  await loadDirectly(page, editor);
  await expect(state).toContainText("publicada ✓");

  // «Próximos 14 días», drawn as the server sent it: each bar under its days.
  await loadDirectly(page, "/es/home");
  const strip = page.getByRole("region", { name: "Próximos 14 días" });
  const days = strip.locator(".home-strip-day");
  await expect(days).toHaveCount(14);
  const bars = strip.locator(".home-strip-row").filter({ hasText: name }).locator(".home-bar");
  await expect(bars).toHaveCount(3);
  const day = async (index: number) => (await days.nth(index).boundingBox())!;
  const bar = async (index: number) => (await bars.nth(index).boundingBox())!;
  // By arrival: today's stay, the one over both, then the one on the changeover day.
  const first = await bar(0);
  const over = await bar(1);
  const next = await bar(2);
  const today = await day(0);
  const second = await day(1);
  const fourth = await day(3);
  const fifth = await day(4);
  const sixth = await day(5);
  const near = (actual: number, expected: number, what: string) =>
    expect(Math.abs(actual - expected), what).toBeLessThanOrEqual(3);
  near(first.x, today.x, "the first stay starts today");
  near(first.x + first.width, fourth.x + fourth.width / 2, "and leaves at midday on the fourth day");
  near(next.x, fourth.x + fourth.width / 2, "the next guest arrives at midday on that day");
  near(next.x + next.width, sixth.x + sixth.width, "and leaves on the sixth day");
  near(over.x, second.x, "the stay over both starts on the second day");
  near(over.x + over.width, fifth.x + fifth.width, "and leaves on the fifth day");
  // The changeover shares a row; the stay over both has a row of its own.
  near(next.y, first.y, "the changeover's two stays share a row");
  expect(over.y, "the stay over both has its own row").toBeGreaterThanOrEqual(
    first.y + first.height,
  );
  await context.close();
});
