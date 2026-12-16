import { expect, test } from "@playwright/test";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US1 (T033): the portal's start sends a host to Inicio, where the tiles count today's
 * arrival, the arrival links to its stay, and the first steps show their progress; each tile opens
 * its screen. axe at 375 and 1280 px. The invitado's view (no «Este mes» tile, no payout step) is
 * covered by the API and portal unit tests. Fictional data.
 */
test("Inicio: the landing page with today's arrivals and the first steps", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("host-home"));
  // The start sends a host who has finished or skipped onboarding to Inicio (FR-004).
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  await expect(page).toHaveURL(/\/es\/properties\/new/);
  // V1 FD 14: a new account's first steps come before the tiles, with the card's own space around.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/home");
  const steps = page.getByRole("region", { name: "Primeros pasos" });
  const tiles = page.getByRole("list", { name: "Resumen del día" });
  await expect(steps).toBeVisible();
  const [card, title, grid] = await Promise.all([
    steps.boundingBox(),
    steps.getByRole("heading", { name: "Primeros pasos" }).boundingBox(),
    tiles.boundingBox(),
  ]);
  expect(title!.x - card!.x).toBeGreaterThanOrEqual(12);
  expect(grid!.y - (card!.y + card!.height)).toBeGreaterThanOrEqual(8);
  await expectNoViolationsAtBothSizes(page, "Inicio for a new account");

  const guide = await publishGuide(page);
  const stay = await addStay(page, guide, 0, 3);

  await page.goto("/es/start");
  await expect(page).toHaveURL(/\/es\/home$/);
  await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
  const tile = (label: string) => tiles.getByRole("link").filter({ hasText: label });
  await expect(tile("Llegan hoy").locator(".stat-tile-value")).toHaveText("1");
  await expect(tile("Por aprobar").locator(".stat-tile-value")).toHaveText("0");
  await expect(tile("Sin respuesta").locator(".stat-tile-value")).toHaveText("0");
  await expect(tile("Este mes")).toBeVisible();

  const movements = page.getByRole("region", { name: "Llegadas y salidas" });
  await expect(movements.getByRole("heading", { name: "Hoy" })).toBeVisible();
  await expect(movements.getByRole("link", { name: "Casa Colibrí" })).toHaveAttribute(
    "href",
    `/es/calendar/stays/${stay.id}`,
  );
  await expect(steps.getByRole("progressbar")).toBeVisible();
  // With a guide published, the day comes first.
  expect((await steps.boundingBox())!.y).toBeGreaterThan((await tiles.boundingBox())!.y);
  await expectNoViolationsAtBothSizes(page, "Inicio");

  await tile("Sin respuesta").click();
  await expect(page).toHaveURL(/\/es\/questions$/);
  await expect(page.getByRole("heading", { name: "Preguntas", level: 1 })).toBeVisible();
});
