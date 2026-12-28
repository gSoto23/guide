import { expect, test } from "@playwright/test";
import { addMember, HOST_PLACE, readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { addStay, guestDay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, expectNoViolationsAtBothSizes } from "../helpers/staff";
import { runSql } from "../helpers/db";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 028 US6 and US7 (T043, T027): the host's side of Benefits codes. The property page shows the
 * zone and today's stay with its code; the stay page shows the code and its last day, checkout + 30
 * (FR-003 as amended 2026-12-27, with no «Extender»), and the guest's guide shows the same day; an
 * agent sees the same; a house saved before the pin was required asks for its location. All data is
 * fictional.
 */
const CODE = /^ECP-[0-9A-Z]{4}-[0-9A-Z]{4}$/;

/** A day `offset` days from today in Costa Rica (UTC−6), as YYYY-MM-DD. */
function day(offset: number): string {
  const date = new Date(Date.now() - 6 * 3_600_000);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** How the guest guide writes a day in Spanish (`benefitsDay`). */
/** «30 de enero», with the year when it isn't this one (spec 045 FR-B01). */
const guideDay = (date: string) => guestDay(date, "es-CR", { day: "numeric", month: "long" });

test("Benefits for hosts: today's stay, the code to checkout + 30, and agents (spec 028 T043)", async ({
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

  // The property page: «Estadía de hoy» with its code and the zone (FR-026).
  await page.goto(`/es/properties/${guide.propertyId}`);
  const card = page.getByRole("region", { name: "Estadía de hoy" });
  await expect(card.getByText("Código de Beneficios · Prueba Copán")).toBeVisible();
  const code = (await card.locator(".benefit-code-value").textContent()) ?? "";
  expect(code).toMatch(CODE);
  await expectNoViolations(page, "property page with Benefits");

  // The stay page: the code, its state and its last day, checkout + 30, with nothing to extend.
  await card.getByRole("link", { name: "Ver la estadía" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/calendar/stays/${stay.id}$`));
  const block = page.locator("section.benefit-code-block");
  await expect(block.locator(".benefit-code-value")).toHaveText(code);
  await expect(block.getByText("Vigente")).toBeVisible();
  const lastDay = day(33);
  const saved = (await (
    await page.request.get(`/api/v1/workspaces/${guide.workspaceId}/stays/${stay.id}`)
  ).json()) as { benefitCode: { validUntil?: string } };
  expect(saved.benefitCode).toMatchObject({ validUntil: lastDay });
  await expect(block.getByRole("button")).toHaveCount(0);
  await expectNoViolationsAtBothSizes(page, "stay page with the code");

  // The guest's guide shows the same last day.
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
    `Válido hasta el ${guideDay(lastDay)}`,
  );
  await guestContext.close();

  // An agent of the workspace sees the same code and last day.
  const agentEmail = uniqueEmail("benefits-agent");
  const agentContext = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const agent = await agentContext.newPage();
  await signIn(agent, agentEmail);
  addMember(guide.workspaceId, agentEmail, "agent");
  await agent.goto(`/es/calendar/stays/${stay.id}`);
  const agentBlock = agent.locator("section.benefit-code-block");
  await expect(agentBlock.locator(".benefit-code-value")).toHaveText(code);
  await expect(agentBlock.getByText(/^Vale hasta el /)).toBeVisible();
  await expect(agentBlock.getByRole("button")).toHaveCount(0);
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
  const missing = page.getByRole("region", { name: "Estadía de hoy" });
  await expect(missing.getByText("Marca la ubicación de la casa")).toBeVisible();
  await expect(missing.getByRole("link", { name: "Editar datos de la casa" })).toHaveAttribute(
    "href",
    `/es/properties/${oldHouse}/details`,
  );
  await expectNoViolations(page, "property page without a pin");
});
