import { expect, test } from "@playwright/test";
import { costaRicaDay, seedRequest } from "../helpers/extras";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectFitsEverywhere, expectFullTileRows } from "../helpers/layout";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US1 (T033), spec 038 US2: the portal's start sends a host to Inicio. A new account sees
 * its first steps and no empty card. With a house, the tiles count today's arrival, the arrival
 * links to its stay, «Próximos 14 días» shows from 1024 px, the house has its card, and each tile
 * opens its screen. axe at 375 and 1280 px. The invitado's view (no «Este mes» tile, no payout
 * step) is covered by the API and portal unit tests. Fictional data.
 */
test("Inicio: the landing page with today's arrivals and the first steps", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("host-home"));
  // The start sends a host who has finished or skipped onboarding to Inicio (FR-004).
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  await expect(page).toHaveURL(/\/es\/properties\/new/);
  // V1 FD 14, spec 038 FR-019: a new account's first steps come first, and no card is empty.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/home");
  const steps = page.getByRole("region", { name: "Primeros pasos" });
  const tiles = page.getByRole("list", { name: "Resumen del día" });
  await expect(steps).toBeVisible();
  const todos = page.getByRole("region", { name: "Por hacer" });
  const movements = page.getByRole("region", { name: "Llegadas y salidas" });
  const strip = page.getByRole("region", { name: "Próximos 14 días" });
  const houses = page.getByRole("region", { name: "Tus casas" });
  const [card, title, next] = await Promise.all([
    steps.boundingBox(),
    steps.getByRole("heading", { name: "Primeros pasos" }).boundingBox(),
    todos.boundingBox(),
  ]);
  expect(title!.x - card!.x).toBeGreaterThanOrEqual(12);
  expect(next!.y - (card!.y + card!.height)).toBeGreaterThanOrEqual(8);
  await expect(todos.getByRole("link")).toHaveText([/Agregar tus datos de pago/]);
  for (const empty of [tiles, movements, strip, houses]) await expect(empty).toHaveCount(0);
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

  await expect(movements.getByRole("heading", { name: /^Hoy, / })).toBeVisible();
  await expect(movements.getByRole("link", { name: /Casa Colibrí/ })).toHaveAttribute(
    "href",
    `/es/calendar/stays/${stay.id}`,
  );
  // FR-017, FR-018: the 14 days only from 1024 px, and the house with who is in it.
  await expect(strip).toBeHidden();
  await expect(houses.getByRole("link", { name: /Casa Colibrí.*Ocupada hasta/ })).toHaveAttribute(
    "href",
    `/es/properties/${guide.propertyId}`,
  );
  // The house's two facts are whole lines: side by side, or one under the other at the same edge.
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const facts = await houses.locator(".home-house-facts > span").evaluateAll((spans) =>
      spans.map((span) => {
        const text = document.createRange();
        text.selectNodeContents(span);
        const lines = [...text.getClientRects()];
        return { x: lines[0]!.x, y: lines[0]!.y, lines: lines.length };
      }),
    );
    expect(facts, `${width} px`).toHaveLength(2);
    expect(facts.map((fact) => fact.lines), `${width} px: a fact splits`).toEqual([1, 1]);
    const [stayFact, opens] = facts as [(typeof facts)[0], (typeof facts)[0]];
    if (opens.y > stayFact.y + 4) expect(opens.x, `${width} px`).toBeCloseTo(stayFact.x, 0);
  }
  // Spec 039 FR-040: the four cards make one row or two and two, never three and one.
  await expectFullTileRows(page, tiles);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(strip.getByRole("listitem").getByRole("link")).toHaveAttribute(
    "href",
    `/es/calendar/stays/${stay.id}`,
  );
  const days = strip.locator(".home-strip-day");
  await expect(days).toHaveCount(14);
  // Today and three nights more, up to the departure day: the bar ends where the fourth day does.
  const [bar, fourth] = await Promise.all([
    strip.locator(".home-bar").boundingBox(),
    days.nth(3).boundingBox(),
  ]);
  expect(Math.abs(bar!.x + bar!.width - (fourth!.x + fourth!.width))).toBeLessThanOrEqual(2);
  await expect(steps.getByRole("progressbar")).toBeVisible();
  // With a guide published, the day comes first.
  expect((await steps.boundingBox())!.y).toBeGreaterThan((await tiles.boundingBox())!.y);
  // A waiting request puts its time in a number's card and in «Por hacer».
  seedRequest(guide, stay.id, {
    name: { es: "Limpieza extra", en: "Extra cleaning" },
    price: 30,
    date: costaRicaDay(1),
  });
  await expectFitsEverywhere(page, "/home", page.locator(".home-house-facts"), {
    allowCut: ".home-bar",
  });
  await page.goto("/es/home");

  await tile("Sin respuesta").click();
  await expect(page).toHaveURL(/\/es\/questions$/);
  await expect(page.getByRole("heading", { name: "Preguntas", level: 1 })).toBeVisible();
});
