import { expect, test, type Page } from "@playwright/test";
import { HOST_PLACE, readyPlace } from "../helpers/benefits";
import { runSql } from "../helpers/db";
import { seedRequest } from "../helpers/extras";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 044 Part A (drawings 1-computadora and 2-celular): one stay's page. The status pill, the
 * dates card with the booking code, «Aprobar» on a pending extra, the guest guide card with
 * «Copiar enlace» and «Mensaje», and the order of the cards on a phone and a computer, in Spanish
 * and English, with axe at both sizes. Fictional data; the booking code is synthetic.
 */
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

/** The day `offset` days from today in Costa Rica, as the helpers count it. */
const day = (offset: number) => {
  const date = new Date(Date.now() - 6 * 3_600_000);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

/** The cards' top edges, in the order they are drawn. */
async function cardOrder(page: Page): Promise<string[]> {
  return page
    .locator(".stay-view > * > section, .stay-view > section")
    .evaluateAll((cards) =>
      cards
        .map((card) => ({ id: card.getAttribute("aria-labelledby") ?? "", box: card.getBoundingClientRect() }))
        .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left)
        .map((card) => card.id),
    );
}

test("a stay's page: where it stands, its dates, extras, guide link and code", async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  readyPlace(HOST_PLACE);
  await signIn(page, uniqueEmail("stay-page"));
  const guide = await publishGuide(page, { name: "Casa Prueba Reserva", place: HOST_PLACE });

  // In the house, leaving in 4 days, with one extra to approve.
  const inHouse = await addStay(page, guide, 0, 4);
  runSql(`UPDATE stay SET check_in_date = $1, guest_name = 'Valeria', guest_count = 2 WHERE id = $2`, [
    day(-6),
    inHouse.id,
  ]);
  seedRequest(guide, inHouse.id, {
    name: { es: "Salida tardía", en: "Late checkout" },
    price: 25,
    date: day(4),
  });

  await page.setViewportSize(PHONE);
  await page.goto(`/es/calendar/stays/${inHouse.id}`);
  await expect(page.getByRole("heading", { name: "Valeria", level: 1 })).toBeVisible();
  await expect(page.locator(".stay-head-phase")).toHaveText("En la casa · sale en 4 días");
  await expect(page.locator(".stay-head-meta")).toHaveText(
    "Casa Prueba Reserva · 2 huéspedes · Directo",
  );
  // The h1 holds the name alone, so it never splits into columns.
  await expect(page.locator(".stay-head-title")).toHaveCSS("display", "block");
  await expect(page.locator(".stay-dates")).toContainText("10 noches");
  await expect(page.locator(".stay-extras")).toContainText("1 por aprobar");
  // On a phone: dates, pending extras, the guide, then the code.
  expect(await cardOrder(page)).toEqual([
    "stay-dates",
    "stay-extras",
    "stay-guide",
    expect.stringMatching(/-title$/),
  ]);
  await expectNoViolationsAtBothSizes(page, "stay page with an extra to approve");

  // «Copiar enlace» copies the stay link, as on Compartir.
  const guideCard = page.locator(".stay-guide");
  await expect(guideCard.getByRole("heading", { name: "Todavía no la abre" })).toBeVisible();
  await guideCard.getByRole("button", { name: "Copiar enlace" }).click();
  await expect(guideCard.getByRole("button", { name: "Enlace copiado" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/\/s\/[A-Za-z0-9_-]{20,}$/);
  await expect(guideCard.locator(".share-url code")).toHaveText(copied);
  // «Mensaje» opens the same message as on Compartir.
  await guideCard.getByRole("button", { name: "Mensaje" }).click();
  await expect(guideCard.locator(".stay-message")).toBeVisible();

  // «Aprobar» answers the request here; the total follows and the pending pill goes.
  await page.locator(".stay-extras").getByRole("button", { name: "Aprobar" }).click();
  await expect(page.locator(".stay-extras")).toContainText("Total aprobado: USD 25");
  await expect(page.locator(".stay-extras")).not.toContainText("por aprobar");
  await expect(page.locator(".stay-extras").getByText("Aprobado", { exact: true })).toBeVisible();

  // A computer: two columns, dates and extras on the left, the guide and the code on the right.
  await page.setViewportSize(DESKTOP);
  await page.reload();
  await expect(page.locator(".stay-dates")).toBeVisible();
  const dates = (await page.locator(".stay-dates").boundingBox())!;
  const guideBox = (await page.locator(".stay-guide").boundingBox())!;
  expect(guideBox.x).toBeGreaterThan(dates.x + dates.width);
  expect(Math.abs(guideBox.y - dates.y)).toBeLessThanOrEqual(2);
  await expect(page.getByRole("button", { name: "Editar huésped", exact: true })).toBeVisible();

  // English.
  await page.goto(`/en/calendar/stays/${inHouse.id}`);
  await expect(page.locator(".stay-head-phase")).toHaveText("In the house · leaves in 4 days");
  await expect(page.locator(".stay-dates")).toContainText("10 nights");
  await expect(page.locator(".stay-guide").getByRole("heading", { name: "Guest guide" })).toBeVisible();

  // A future Airbnb booking with no name: «Reserva de Airbnb», «Agregar nombre», the code to copy.
  const airbnb = await addStay(page, guide, 3, 1);
  runSql(`UPDATE stay SET channel = 'Airbnb', booking_reference = 'HMTEST0441' WHERE id = $1`, [
    airbnb.id,
  ]);
  await page.setViewportSize(PHONE);
  await page.goto(`/es/calendar/stays/${airbnb.id}`);
  await expect(page.getByRole("heading", { name: "Reserva de Airbnb", level: 1 })).toBeVisible();
  await expect(page.locator(".stay-head-phase")).toHaveText("Llega en 3 días");
  await expect(page.locator(".stay-head-meta")).toHaveText("Casa Prueba Reserva");
  await expect(page.getByRole("button", { name: "Agregar nombre" })).toBeVisible();
  await expect(page.locator(".stay-reference")).toContainText("HMTEST0441");
  await expect(page.locator(".stay-extras")).toContainText("Todavía no ha pedido extras.");
  // With nothing to approve, Extras comes last.
  expect((await cardOrder(page)).at(-1)).toBe("stay-extras");
  await page.getByRole("button", { name: "Agregar nombre" }).click();
  await page.getByLabel("Nombre del huésped").fill("Ana");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "Ana", level: 1 })).toBeVisible();

  // Ended two weeks ago: the guide is closed and the link opens Benefits until checkout + 30.
  const ended = await addStay(page, guide, 1, 4);
  runSql(
    `UPDATE stay SET check_in_date = $1, checkout_date = $2, guest_name = 'Ethan' WHERE id = $3`,
    [day(-18), day(-14), ended.id],
  );
  await page.goto(`/es/calendar/stays/${ended.id}`);
  await expect(page.locator(".stay-head-phase")).toHaveText(/^Terminó el /);
  await expect(page.locator(".stay-guide").getByRole("heading", { name: "Cerrada" })).toBeVisible();
  await expect(page.locator(".stay-guide")).toContainText(/Su enlace solo abre Beneficios, hasta el /);
  await expect(page.locator(".stay-guide").getByRole("button")).toHaveCount(0);
  await expect(page.locator(".stay-extras")).toContainText("No pidió extras.");
  await expectNoViolationsAtBothSizes(page, "ended stay page");
});
