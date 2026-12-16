import { expect, test, type Page } from "@playwright/test";
import { addMember } from "../helpers/benefits";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectFits, LAYOUT_WIDTHS } from "../helpers/layout";

/**
 * A house's Resumen (founder 2026-12-16): the header, one notice that follows the guide's state,
 * three cards in one row on a desktop (a phone puts the guide's link before the month), and one
 * card with the house's data, where a missing value leads to its place. Owners, admins and the
 * invitado, every width, both languages. Fictional data.
 */
const titles = (page: Page) =>
  page.locator("main").getByRole("heading", { level: 2 }).allTextContents();

test("Resumen: one notice, three cards and the house's data", async ({ page, browser }) => {
  test.setTimeout(400_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, uniqueEmail("house-summary"));
  const guide = await publishGuide(page, { name: "Casa Colibrí" });
  const url = `/es/properties/${guide.propertyId}`;
  const notice = page.locator(".guide-notice");
  const cards = page.locator(".summary-cards > .card");
  const data = page.getByRole("region", { name: "Datos de la casa" });

  // No stay today: the card says so and leads to the house's stays.
  await page.goto(url);
  const today = page.getByRole("region", { name: "Estadía de hoy" });
  await expect(today.getByText("Hoy no hay estadía.")).toBeVisible();
  await expect(today.getByRole("link", { name: "Ver las estadías de la casa" })).toHaveAttribute(
    "href",
    `/es/calendar?propertyId=${guide.propertyId}`,
  );

  // The desktop order, at full width, with three equal cards.
  await addStay(page, guide, 0, 3);
  await page.goto(url);
  await expect(today.getByRole("link", { name: "Ver la estadía" })).toBeVisible();
  await expect(page.getByText("Guía publicada", { exact: true })).toBeVisible();
  await expect(page.getByText("Plan Free", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver como huésped" })).toHaveAttribute(
    "href",
    `${url}/guide/preview`,
  );
  await expect(notice.getByText(/^Falta: /)).toBeVisible();
  await expect(notice.getByRole("link", { name: "Completar la guía" })).toHaveAttribute(
    "href",
    `${url}/guide`,
  );
  const rest = ["Estadía de hoy", "Este mes", "Compartir la guía", "Datos de la casa"];
  expect((await titles(page))[0]).toMatch(/^Tu guía está publicada, pero va al \d+\s%$/);
  expect((await titles(page)).slice(1)).toEqual(rest);
  await expect(cards).toHaveCount(3);
  const boxes = await cards.evaluateAll((all) => all.map((card) => card.getBoundingClientRect()));
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
  expect(Math.max(...boxes.map((box) => box.width)) - boxes[0]!.width).toBeLessThan(1);
  const dataBox = (await data.boundingBox())!;
  expect(Math.round(dataBox.width)).toBe(Math.round(boxes[2]!.right - boxes[0]!.left));

  // A value the guide lacks leads to where it goes; the two «Editar» have their own names.
  await expect(data.getByRole("link", { name: "Falta agregarlo" }).first()).toHaveAttribute(
    "href",
    `${url}/details`,
  );
  await expect(data.getByRole("link", { name: "Editar acceso y ubicación" })).toHaveAttribute(
    "href",
    `${url}/details`,
  );
  await expect(data.getByLabel("Plan de Casa Colibrí")).toBeVisible();

  // The month's read fails: the other two fill the row.
  await page.route("**/month", (route) => route.abort());
  await page.goto(url);
  await expect(cards).toHaveCount(2);
  const pair = await cards.evaluateAll((all) => all.map((card) => card.getBoundingClientRect()));
  expect(Math.round(pair[1]!.right)).toBe(Math.round(dataBox.x + dataBox.width));
  await page.unroute("**/month");

  // A phone: the guide's link before the month.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  await expect(cards).toHaveCount(3);
  expect((await titles(page)).slice(1)).toEqual([rest[0], rest[2], rest[1], rest[3]]);
  await expect(page.getByRole("link", { name: "Ver como huésped" })).toHaveCount(0);

  for (const locale of ["es", "en"] as const) {
    for (const width of LAYOUT_WIDTHS) {
      await page.setViewportSize({ width, height: width < 1024 ? 800 : 900 });
      await page.goto(`/${locale}/properties/${guide.propertyId}`);
      await expect(cards).toHaveCount(3);
      await expect(page.locator(".summary-cards [aria-busy=true]")).toHaveCount(0);
      await expect(page.locator(".house-data-plan select")).toBeVisible();
      await expectFits(page, `/${locale} Resumen at ${width} px`);
    }
  }

  // An invitado reads the page: no plan, no edits, «Sin definir» for a missing value.
  const agentEmail = uniqueEmail("house-summary-agent");
  const context = await browser.newContext({ locale: "es-CR" });
  const agent = await context.newPage();
  await signIn(agent, agentEmail);
  addMember(guide.workspaceId, agentEmail, "agent");
  await agent.goto(url);
  const read = agent.getByRole("region", { name: "Datos de la casa" });
  await expect(read.getByText("Sin definir").first()).toBeVisible();
  await expect(read.getByRole("link")).toHaveCount(0);
  await expect(read.getByRole("button")).toHaveCount(0);
  await expect(agent.getByText(/^Plan /)).toHaveCount(0);
  await expect(agent.getByText("tu parte generada")).toHaveCount(0);
  await expect(agent.locator(".guide-notice").getByRole("link")).toHaveText("Abrir la guía");
  await context.close();

  // Changes guests don't see yet join the same notice, and stand alone once nothing is missing.
  // Here they are the guide's translations, which start 20 s after its last save: the test waits
  // for all of them, so that none lands after the publish below. (The house's facts are no such
  // change: guests read them live.)
  await page.setViewportSize({ width: 1440, height: 900 });
  const request = page.request;
  type View = {
    draftState: string;
    hasUnpublishedChanges: boolean;
    sections: { items: { kind: string; texts: Record<string, { state: string }> }[] }[];
    missingTopics: { topicId: string }[];
  };
  const guideView = async () => (await (await request.get(`${guide.base}/guide`)).json()) as View;
  await expect
    .poll(
      async () => {
        const { draftState, hasUnpublishedChanges, sections } = await guideView();
        const waiting = sections
          .flatMap((section) => section.items)
          .filter((item) => Object.values(item.texts).some((text) => text.state !== "current"))
          .map((item) => item.kind);
        return { draftState, hasUnpublishedChanges, waiting };
      },
      { message: "the guide's translations are done", timeout: 120_000 },
    )
    .toEqual({ draftState: "ready", hasUnpublishedChanges: true, waiting: [] });
  await page.goto(url);
  await expect(notice.getByText(/También tienes cambios/)).toBeVisible();
  for (const { topicId } of (await guideView()).missingTopics) {
    const marked = await request.put(`${guide.base}/guide/topics/${topicId}`, {
      data: { mark: "not_applicable" },
    });
    expect(marked.ok(), await marked.text()).toBe(true);
  }
  expect((await guideView()).missingTopics).toEqual([]);
  await page.goto(url);
  await expect(notice.getByRole("heading", { name: "Tienes cambios sin publicar" })).toBeVisible();
  await expect(notice.getByRole("link", { name: "Revisar y publicar" })).toBeVisible();

  // Published and complete: no notice, and no setup steps though no calendar is connected.
  const check = (await (await request.get(`${guide.base}/guide/publish-check`)).json()) as {
    revisionHash: string;
  };
  const published = await request.post(`${guide.base}/guide/publish`, {
    data: { expectedRevisionHash: check.revisionHash },
  });
  expect(published.ok(), await published.text()).toBe(true);
  await page.goto(url);
  await expect(cards).toHaveCount(3);
  expect(await titles(page)).toEqual(rest);

  // Not published: the setup steps, and the link waits.
  expect((await request.post(`${guide.base}/guide/unpublish`)).ok()).toBe(true);
  await page.goto(url);
  await expect(page.getByText("Guía no publicada", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Primeros pasos" })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copiar enlace" })).toHaveCount(0);
});
