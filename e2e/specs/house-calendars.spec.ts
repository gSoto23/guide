import { expect, test } from "@playwright/test";
import { addMember } from "../helpers/benefits";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { CERTIFICATE_DIR, startIcalServer, type IcalServer } from "../helpers/ical-server";
import { expectFits, LAYOUT_WIDTHS } from "../helpers/layout";

/**
 * A house's «Calendario» holds its calendar links and upcoming stays under the month (founder
 * 2026-12-16; they were on Resumen): the same actions as before, a change shown in the month at
 * once, calendar links for owners and admins only, and a layout that fits every width in both
 * languages. The feed needs the settings named in properties-us3-calendar.spec.ts. Fictional data.
 */
const FEED = "house-calendars";
let server: IcalServer;

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test.beforeAll(async () => {
  server = await startIcalServer(CERTIFICATE_DIR);
  server.setFeed(FEED, [
    { uid: "res-1@fixture.test", start: day(3), end: day(6), summary: "Reserved" },
    { uid: "block-1@fixture.test", start: day(9), end: day(11), summary: "Not available" },
  ]);
});

test.afterAll(async () => {
  await server?.close();
});

test("a house's stays and calendar links sit under its month", async ({ page, browser }) => {
  test.setTimeout(400_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, uniqueEmail("house-calendars"));
  const guide = await publishGuide(page, { name: "Casa Colibrí" });
  await addStay(page, guide, 0, 2);
  const url = `/es/calendar?propertyId=${guide.propertyId}`;

  // Without a house there is only the calendar.
  await page.goto("/es/calendar");
  await expect(page.locator(".calendar-timeline")).toBeVisible();
  await expect(page.locator(".house-calendars")).toHaveCount(0);

  // The month comes first, then the stays and, beside them, the calendars.
  await page.goto(url);
  const stays = page.getByRole("region", { name: "Próximas estadías" });
  const feeds = page.getByRole("region", { name: "Calendarios", exact: true });
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await expect(feeds.getByRole("button", { name: "Agregar un calendario" })).toBeVisible();
  const [grid, left, right] = [
    (await page.locator(".calendar-grid").boundingBox())!,
    (await stays.boundingBox())!,
    (await feeds.boundingBox())!,
  ];
  expect(left.y).toBeGreaterThan(grid.y + grid.height);
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(Math.round(right.y)).toBe(Math.round(left.y));

  // A calendar added here brings its stays to the list and to the month, with no reload.
  const bars = page.locator(".calendar-grid .calendar-bar");
  const before = await bars.count();
  await feeds.getByRole("button", { name: "Agregar un calendario" }).click();
  await feeds.getByLabel("Enlace para exportar el calendario (iCal)").fill(server.url(FEED));
  await feeds.getByLabel("Canal", { exact: true }).selectOption("airbnb");
  await feeds.getByRole("button", { name: "Revisar y guardar" }).click();
  await expect(feeds.getByText(/Encontramos 1 estadía próxima/)).toBeVisible({ timeout: 20_000 });
  await expect(stays.locator("li.content-item")).toHaveCount(2);
  // A stay added by hand that starts today is always in this month.
  await stays.getByRole("button", { name: "Agregar una estadía a mano" }).click();
  await stays.getByLabel(/^Fecha de entrada/).fill(day(0));
  await stays.getByLabel(/^Fecha de salida/).fill(day(1));
  await stays.getByLabel("Cantidad de huéspedes").fill("2");
  await stays.getByLabel("Nombre del huésped (opcional)").fill("Lucía Vargas");
  await stays.getByRole("button", { name: "Agregar estadía" }).click();
  await expect(stays.getByText("Estadía agregada.")).toBeVisible();
  await expect.poll(() => bars.count()).toBeGreaterThan(before);
  await expect(page.locator(".calendar-grid").getByText("Lucía Vargas").first()).toBeVisible();

  for (const locale of ["es", "en"] as const) {
    for (const width of LAYOUT_WIDTHS) {
      await page.setViewportSize({ width, height: width < 1024 ? 800 : 900 });
      await page.goto(`/${locale}/calendar?propertyId=${guide.propertyId}`);
      await expect(page.locator(".house-feeds .content-item")).toHaveCount(1);
      await expect(page.locator(".house-stays .content-item").first()).toBeVisible();
      await expectFits(page, `/${locale}/calendar at ${width} px`, { selector: ".house-calendars" });
    }
  }

  // An invitado reads the stays and gets no calendar links, as on Resumen before.
  const agentEmail = uniqueEmail("house-calendars-agent");
  const context = await browser.newContext({ locale: "es-CR" });
  const agent = await context.newPage();
  await signIn(agent, agentEmail);
  addMember(guide.workspaceId, agentEmail, "agent");
  await agent.goto(url);
  await expect(agent.getByRole("heading", { name: "Próximas estadías" })).toBeVisible();
  await expect(agent.locator(".house-stays .content-item").first()).toBeVisible();
  await expect(agent.locator(".house-feeds")).toHaveCount(0);
  await expect(agent.locator(".house-stays .row-menu")).toHaveCount(0);
  await expect(agent.getByRole("button", { name: "Agregar una estadía a mano" })).toHaveCount(0);
  await context.close();
});
