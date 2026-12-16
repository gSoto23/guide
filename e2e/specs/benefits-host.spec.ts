import { expect, test } from "@playwright/test";
import { addMember, HOST_PLACE, readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, expectNoViolationsAtBothSizes } from "../helpers/staff";
import { runSql } from "../helpers/db";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 028 US6 and US7 (T043, T027): the host's side of Benefits codes. The property page shows the
 * zone and today's stay with its code; the stay page shows the code and its last day; an owner
 * extends it and the guest's guide shows the new day; an agent sees the code but no «Extender»; a
 * house saved before the pin was required asks for its location. All data is fictional.
 */
const CODE = /^ECP-[0-9A-Z]{4}-[0-9A-Z]{4}$/;

/** A day `offset` days from today in Costa Rica (UTC−6), as YYYY-MM-DD. */
function day(offset: number): string {
  const date = new Date(Date.now() - 6 * 3_600_000);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** How the guest guide writes a day in Spanish (`benefitsDay`). */
const guideDay = (date: string) =>
  new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

test("Benefits for hosts: today's stay, the code, «Extender» and agents (spec 028 T043)", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  readyPlace(HOST_PLACE);
  seedBusiness(HOST_PLACE, {
    name: `Café Prueba ${Date.now() % 1_000_000}`,
    category: "food",
    discount: 10,
    conditionEs: "En bebidas",
  });
  await signIn(page, uniqueEmail("benefits-host"));
  const guide = await publishGuide(page, { name: "Casa Almendro", place: HOST_PLACE });
  // Three nights from today: checkout is in 3 days.
  const stay = await addStay(page, guide, 0, 3);

  // The property page: the zone and «Estadía de hoy» with its code (FR-026).
  await page.goto(`/es/properties/${guide.propertyId}`);
  const card = page.locator("section.property-benefits");
  await expect(card.getByText("Zona: Prueba Copán")).toBeVisible();
  await expect(card.getByRole("heading", { name: "Estadía de hoy" })).toBeVisible();
  const code = (await card.locator(".benefit-code-value").textContent()) ?? "";
  expect(code).toMatch(CODE);
  await expectNoViolations(page, "property page with Benefits");
  // V1: on the phone, today's stay comes before the house's details, and only once.
  await page.setViewportSize({ width: 390, height: 844 });
  const today = page.getByRole("heading", { name: "Estadía de hoy" });
  await expect(today).toHaveCount(1);
  const facts = page.getByRole("heading", { level: 2 });
  await expect(facts.first()).toHaveText("Estadía de hoy");
  // V1 H5: the guide, this month and the property link come before the calendars and the stays.
  const order = ["Guía", "Este mes en Casa Almendro", "Enlace de la propiedad", "Calendarios"];
  for (const name of [...order, "Próximas estadías"]) {
    await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  }
  const titles = (await facts.allTextContents()).filter((title) =>
    [...order, "Próximas estadías"].includes(title),
  );
  expect(titles).toEqual([...order, "Próximas estadías"]);
  await expectNoViolations(page, "property page with today's stay on the phone");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(today).toHaveCount(1);
  // On a desktop they stay in the side column, beside the calendars.
  const left = async (name: string) =>
    (await page.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!.x;
  expect(await left("Guía")).toBeGreaterThan((await left("Calendarios")) + 300);

  // The stay page: the code, its state and «Extender» for the owner (FR-025).
  await card.getByRole("link", { name: "Ver la estadía" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/calendar/stays/${stay.id}$`));
  const block = page.locator("section.benefit-code-block");
  await expect(block.locator(".benefit-code-value")).toHaveText(code);
  await expect(block.getByText("Vigente")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "stay page with the code");
  // Opening moves focus to the date, whose description gives the range; saving gives it back.
  await block.getByRole("button", { name: "Extender" }).click();
  const until = block.getByLabel("Vale hasta");
  await expect(until).toBeFocused();
  await expect(until).toHaveAccessibleDescription(/^Elige un día del /);
  const extended = day(8);
  await until.fill(extended);
  await expectNoViolationsAtBothSizes(page, "extend form");
  await block.getByRole("button", { name: "Guardar" }).click();
  await expect(block.getByRole("status")).toHaveText(/^Listo: el código vale hasta el /);
  await expect(block.getByRole("button", { name: "Extender" })).toBeFocused();
  await expect(block.getByText(/^Extendido hasta el /)).toBeVisible();
  const saved = (await (
    await page.request.get(`/api/v1/workspaces/${guide.workspaceId}/stays/${stay.id}`)
  ).json()) as { benefitCode: { validUntil?: string; extendedUntil?: string | null } };
  expect(saved.benefitCode).toMatchObject({ validUntil: extended, extendedUntil: extended });

  // The guest's guide shows the new last day.
  const guestContext = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  const guest = await guestContext.newPage();
  await guest.goto(await stayLink(page, guide, stay.id));
  await guest
    .getByRole("navigation", { name: "Secciones de la guía" })
    .getByRole("link", { name: "Beneficios" })
    .click();
  await expect(guest.locator("section.benefit-card .benefit-valid")).toHaveText(
    `Válido hasta el ${guideDay(extended)}`,
  );
  await guestContext.close();

  // An agent of the workspace sees the code but cannot extend it.
  const agentEmail = uniqueEmail("benefits-agent");
  const agentContext = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const agent = await agentContext.newPage();
  await signIn(agent, agentEmail);
  addMember(guide.workspaceId, agentEmail, "agent");
  await agent.goto(`/es/calendar/stays/${stay.id}`);
  const agentBlock = agent.locator("section.benefit-code-block");
  await expect(agentBlock.locator(".benefit-code-value")).toHaveText(code);
  await expect(agentBlock.getByText(/^Vale hasta el /)).toBeVisible();
  await expect(agentBlock.getByRole("button", { name: "Extender" })).toHaveCount(0);
  await expectNoViolations(agent, "stay page for an agent");
  await agentContext.close();

  // A house saved before the pin was required: «Marca la ubicación de la casa» (FR-008a).
  const created = await page.request.post(`/api/v1/workspaces/${guide.workspaceId}/properties`, {
    data: {
      name: "Casa Sin Pin",
      addressLine1: "Calle Ficticia 7",
      city: "Copán Ruinas",
      country: HOST_PLACE.country,
      pin: HOST_PLACE.pin,
      timeZone: HOST_PLACE.timeZone,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 2,
      guideLanguages: ["es"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id: oldHouse } = (await created.json()) as { id: string };
  runSql(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [oldHouse]);
  await page.goto(`/es/properties/${oldHouse}`);
  const missing = page.locator("section.property-benefits");
  await expect(missing.getByText("Marca la ubicación de la casa")).toBeVisible();
  await expect(missing.getByRole("link", { name: "Editar datos de la casa" })).toHaveAttribute(
    "href",
    `/es/properties/${oldHouse}/details`,
  );
  await expectNoViolations(page, "property page without a pin");
});
