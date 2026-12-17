import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { drawnPhoto as photo } from "../helpers/photo";

/**
 * 031b T034 (staging, 2026-12-15): once the guide's service worker controls the page, a photo must
 * still load. The media route answers with a 302 to another origin (the bucket on staging; the
 * portal's local media route here), and the worker follows it with its own `fetch()`.
 */
test("a guide photo loads once the service worker controls the page", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await signIn(page, uniqueEmail("sw-media"));
  const guide = await publishGuide(page);
  await page.goto(`/es/properties/${guide.propertyId}`);
  await page
    .locator(".cover-actions input[type=file]")
    .setInputFiles({ name: "casa.jpg", mimeType: "image/jpeg", buffer: await photo(page) });
  await expect(page.locator("img.cover-photo")).toBeVisible({ timeout: 120_000 });
  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const link = (await page.locator(".share-url code").textContent()) ?? "";

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const failed: string[] = [];
  context.on("requestfailed", (request) =>
    failed.push(`${request.url()} ${request.failure()?.errorText ?? ""}`),
  );
  const guest = await context.newPage();
  await guest.goto(`${link}/es`);
  await guest.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first load ran before the worker existed; this one goes through it.
  await guest.reload();
  expect(await guest.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const cover = guest.locator("img.cover");
  await expect(cover).toHaveAttribute("src", /\/api\/v1\/guest\/media\//);
  await expect
    .poll(
      () =>
        cover.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : -1)),
      { message: `the cover loads under the worker; failed: ${failed.join(" | ")}` },
    )
    .toBeGreaterThan(0);
  expect(failed.filter((entry) => entry.includes("/api/v1/guest/media/"))).toEqual([]);

  // Over the cover the bar is see-through; «Emergencia» keeps its red on a solid light pill, so it is
  // readable on any photo (036b staging note; axe cannot measure text over an image).
  const pill = (selector: string) =>
    guest
      .locator(selector)
      .evaluate((button) => getComputedStyle(button, "::before").backgroundColor);
  expect(await pill(".bar-hero .bar-lang"), "the bar is over the cover").toMatch(/^rgba\(0, 0, 0/);
  expect(await pill(".bar-hero .bar-emergency")).toBe("rgb(253, 232, 232)");
  await expect(guest.locator(".bar-hero .bar-emergency")).toHaveCSS("color", "rgb(195, 21, 27)");
  await context.close();
});
