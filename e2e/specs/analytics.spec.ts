import { expect, test, type Page } from "@playwright/test";
import { addMember, ANALYTICS_PLACE, readyPlace, seedBusiness } from "../helpers/benefits";
import { querySql, runSql } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { businessIdOf, seedPurchase } from "../helpers/provider";
import { expectFitsEverywhere, expectFullTileRows } from "../helpers/layout";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 032c US1 (T014; quickstart scenarios 1–3): «Analítica». A house in Mérida with three
 * stays, stay-link opens, four guest questions and four purchases at two businesses (one
 * cancelled), written straight to the e2e database. The owner reads every number; the filters
 * live in the address and survive a reload; the old house address lands on Analítica with the
 * house chosen; an invitado gets no «Tus ganancias», on the page or in the response. All data is
 * fictional.
 */
const day = (offset: number) => {
  const date = new Date(Date.now() - 6 * 3_600_000);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

const tile = (page: Page, label: string) =>
  page
    .locator(".stat-tile")
    .filter({ has: page.locator(".stat-tile-label").getByText(label, { exact: true }) });

test("Analítica: the guide's value and the network, filters and roles (T014)", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const tag = Date.now() % 1_000_000;
  const soda = `Soda Analítica ${tag}`;
  const cafe = `Café Analítica ${tag}`;
  readyPlace(ANALYTICS_PLACE);
  for (const name of [soda, cafe]) {
    seedBusiness(ANALYTICS_PLACE, {
      name,
      category: "food",
      discount: 10,
      conditionEs: "En el local",
    });
  }

  await signIn(page, uniqueEmail("analitica-anfitrion"));
  const guide = await publishGuide(page, { name: "Casa Colibrí", place: ANALYTICS_PLACE });
  const ws = guide.workspaceId;

  // Stays: two checked in 3 days ago (one opened its link), one 10 days ago that opened it.
  const opened = await addStay(page, guide, -3, 5);
  await addStay(page, guide, -3, 5);
  const older = await addStay(page, guide, -10, 3);
  runSql(
    `UPDATE stay SET guide_opened_at = CASE WHEN id = $1 THEN now() - interval '2 days'
       ELSE now() - interval '9 days' END WHERE id IN ($1, $2)`,
    [opened.id, older.id],
  );
  // Stay-link opens: 3 two days ago, 2 nine days ago.
  for (const [offset, opens] of [
    [-2, 3],
    [-9, 2],
  ] as const) {
    runSql(
      `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
       VALUES ($1, $2, $3, 'stay', $4)`,
      [ws, guide.propertyId, day(offset), opens],
    );
  }
  // Questions yesterday: three answered, one the chat couldn't answer.
  const [conversation] = querySql<{ id: string }>(
    `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language)
     VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es') RETURNING id`,
    [ws, guide.propertyId],
  );
  for (let seq = 1; seq <= 4; seq += 1) {
    const [message] = querySql<{ id: string }>(
      `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body, created_at)
       VALUES ($1, $2, $3, 'guest', $4, now() - interval '1 day') RETURNING id`,
      [ws, conversation!.id, seq, `¿Pregunta de prueba ${seq}?`],
    );
    runSql(
      `INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, classification,
         decision, reason, created_at)
       VALUES ($1, $2, $3, '{"topic": "wifi"}', $4, $5, now() - interval '1 day')`,
      [
        ws,
        conversation!.id,
        message!.id,
        seq === 4 ? "held" : "answered",
        seq === 4 ? "not_confident" : null,
      ],
    );
  }
  // Purchases with the opened stay's code: 2 × ₡6 000 at the soda, ₡8 000 at the café, and a
  // cancelled ₡5 000 there. Guests saved 10 %: ₡2 000.
  seedPurchase(opened.id, businessIdOf(soda), 6_000);
  seedPurchase(opened.id, businessIdOf(soda), 6_000);
  seedPurchase(opened.id, businessIdOf(cafe), 8_000);
  seedPurchase(opened.id, businessIdOf(cafe), 5_000, { cancelled: true });
  const [earned] = querySql<{ crc: number }>(
    `SELECT coalesce(sum(amount_crc), 0)::int AS crc FROM host_earning WHERE workspace_id = $1`,
    [ws],
  );
  expect(earned!.crc).toBe(600);

  // Scenario 1: the owner, every house, the last 30 days.
  await page.goto("/es/analytics");
  await expect(page.getByRole("heading", { name: "Analítica", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Propiedad")).toHaveValue("");
  const period = page.getByRole("group", { name: "Periodo" });
  await expect(period.getByRole("button", { pressed: true })).toHaveText("30 días");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Aperturas por día",
    "Sobre qué preguntan",
    "Red de comercios",
    "Extras",
  ]);
  await expect(tile(page, "Aperturas de la guía").locator(".stat-tile-value")).toHaveText("5");
  await expect(tile(page, "Estadías que la abrieron").locator(".stat-tile-value")).toHaveText(
    /^67\s?%$/,
  );
  await expect(tile(page, "Estadías que la abrieron")).toContainText(
    "2 de 3 · 1,7 veces por reserva",
  );
  await expect(tile(page, "Preguntas respondidas").locator(".stat-tile-value")).toHaveText(
    /^75\s?%$/,
  );
  await expect(tile(page, "Preguntas respondidas")).toContainText("3 de 4");
  await expect(
    tile(page, "Preguntas respondidas").getByRole("link", { name: "1 sin respuesta" }),
  ).toHaveAttribute("href", "/es/questions");
  await expect(tile(page, "Tus ganancias").locator(".stat-tile-value")).toHaveText("₡600");
  await expect(tile(page, "Tus ganancias")).toContainText("3 compras en la red");
  // Spec 039 FR-040: the four cards make one row or two and two, never three and one.
  await expectFullTileRows(page, page.locator(".analytics .stat-tiles").first());

  // Spec 038 FR-030: one day at a time on the chart, with the keyboard too; the table on request.
  const chart = page.getByRole("slider", { name: "Día de la gráfica" });
  await expect(chart).toHaveAttribute("aria-valuetext", /: 3 aperturas$/);
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuetext", /: 0 aperturas$/);
  await page.keyboard.press("End");
  await expect(chart).toHaveAttribute("aria-valuenow", "30");
  await expect(page.locator(".line-chart-label")).toHaveText(/^0 · /);
  const table = page.getByRole("table", { name: "Aperturas por día" });
  await expect(table).toBeAttached();
  await page.getByRole("button", { name: "Ver como tabla" }).click();
  await expect(table.getByRole("row")).toHaveCount(31);
  await page.getByRole("button", { name: "Ocultar la tabla" }).click();
  const filtered = page.url();
  await expectFitsEverywhere(page, "/analytics", page.locator(".line-chart-label"));
  await page.goto(filtered);

  const network = page.getByRole("region", { name: "Red de comercios" });
  await expect(network.locator(".analytics-figures > li")).toHaveText([
    /^₡20\s000ventas$/,
    /^₡2\s000ahorraron$/,
    "3compras",
  ]);
  const businesses = network.getByRole("list", { name: "Donde más compran" });
  await expect(businesses.getByRole("listitem")).toHaveCount(2);
  await expect(businesses.getByRole("listitem").first()).toContainText(soda);
  await expect(businesses.getByRole("listitem").first()).toContainText("2 compras");
  await expect(page.getByRole("region", { name: "Extras" })).toContainText(
    "Ningún pedido en este periodo.",
  );

  // Scenario 3: the house and 7 days, kept in the address and through a reload.
  await page.getByLabel("Propiedad").selectOption({ label: "Casa Colibrí" });
  await period.getByRole("button", { name: "7 días" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/es/analytics\\?period=7&propertyId=${guide.propertyId}$`),
  );
  await page.reload();
  await expect(page.getByLabel("Propiedad")).toHaveValue(guide.propertyId);
  await expect(period.getByRole("button", { pressed: true })).toHaveText("7 días");
  await expect(tile(page, "Estadías que la abrieron")).toContainText(
    "1 de 2 · 1,5 veces por reserva",
  );
  await expect(
    tile(page, "Preguntas respondidas").getByRole("link", { name: "1 sin respuesta" }),
  ).toHaveAttribute("href", `/es/questions?propertyId=${guide.propertyId}`);
  await expect(tile(page, "Tus ganancias")).toContainText("3 compras en la red");

  await page.goto(`/es/properties/${guide.propertyId}/analytics`);
  await expect(page).toHaveURL(new RegExp(`/es/analytics\\?propertyId=${guide.propertyId}$`));
  await expect(page.getByLabel("Propiedad")).toHaveValue(guide.propertyId);

  // Scenario 2: an invitado sees the network without «Tus ganancias», and isn't sent it.
  const agentEmail = uniqueEmail("analitica-invitado");
  const agentContext = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const agent = await agentContext.newPage();
  await signIn(agent, agentEmail);
  addMember(ws, agentEmail, "agent");
  await agent.goto("/es/analytics");
  await expect(tile(agent, "Compras en la red").locator(".stat-tile-value")).toHaveText("3");
  await expect(tile(agent, "Tus ganancias")).toHaveCount(0);
  await expectFitsEverywhere(agent, "/analytics", agent.locator(".line-chart-label"));
  const response = await agent.request.get(`/api/v1/workspaces/${ws}/analytics?period=30`);
  expect(response.ok()).toBe(true);
  expect(await response.text()).not.toContain("earningsCrc");
  await agentContext.close();
});
