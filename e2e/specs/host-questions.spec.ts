import { expect, test } from "@playwright/test";
import {
  openChat,
  propertyLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";
import { runSql } from "../helpers/db";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US4 (T033): two questions the chat couldn't answer reach Preguntas. The host saves one
 * answer into a guide block and publishes it; with another unpublished change waiting, the form
 * says so and offers «Guardar sin publicar»; the other question is discarded. Both end under
 * «Resueltas». The guest's new answer is checked in the chat. Fake model; fictional data.
 */
test("Preguntas: turning unanswered questions into guide content", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("host-questions"));
  const guide = await publishGuide(page);

  const visitor = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await visitor.newPage();
  await guest.goto(await propertyLink(page, guide));
  await openChat(guest);
  const dialog = guest.getByRole("dialog");
  for (const question of ["¿Venden helados de mango?", "¿Tienen trompos de madera?"]) {
    await sendChatMessage(guest, question);
    await expect(dialog.locator(".chat-msg-assistant").last()).toContainText(
      "No encuentro esto en la guía",
      { timeout: 15_000 },
    );
  }
  await visitor.close();

  // The worker writes each question's trace after its reply: wait for both (032a audit).
  await expect(async () => {
    await page.goto("/es/questions");
    await expect(page.getByRole("button", { name: "Pendientes (2)" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Pendientes (2)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const mango = page.locator(".question-card").filter({ hasText: "¿Venden helados de mango?" });
  const trompos = page.locator(".question-card").filter({ hasText: "¿Tienen trompos de madera?" });
  await expect(mango).toContainText("Sin información");
  await expectNoViolationsAtBothSizes(page, "Preguntas");

  // Another change waits unpublished: the form says so and offers saving without publishing.
  runSql(`UPDATE guide SET has_unpublished_changes = true WHERE property_id = $1`, [
    guide.propertyId,
  ]);
  await mango.getByRole("button", { name: "Responder" }).click();
  await expect(mango.getByText(/otros cambios sin publicar/)).toBeVisible();
  await expect(mango.getByRole("button", { name: "Guardar sin publicar" })).toBeVisible();
  await mango.getByLabel("Bloque de la guía").selectOption({ index: 0 });
  await mango.getByLabel("Respuesta").fill("En la pulpería de la esquina venden helados de mango.");
  await expectNoViolationsAtBothSizes(page, "Preguntas with the answer form");
  await mango.getByRole("button", { name: "Guardar en la guía" }).click();
  await expect(mango.getByText("Respuesta guardada.")).toBeVisible();
  await expect(mango.getByText("Guardada en la guía")).toBeVisible();

  await trompos.getByRole("button", { name: "Descartar" }).click();
  await expect(trompos.getByText("Descartada")).toBeVisible();

  await page.getByRole("button", { name: "Resueltas" }).click();
  await expect(page.locator(".question-card")).toHaveCount(2);
  await page.getByRole("button", { name: "Pendientes (0)" }).click();
  await expect(page.getByText("No hay preguntas pendientes.")).toBeVisible();

  // The published answer now reaches guests.
  const later = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const again = await later.newPage();
  await again.goto(await propertyLink(page, guide));
  await openChat(again);
  await sendChatMessage(again, "¿Venden helados de mango?");
  await expect(again.getByRole("dialog").locator(".chat-msg-assistant").last()).toContainText(
    "pulpería",
    { timeout: 15_000 },
  );
  await later.close();

  // Spec 038 FR-013: «Responder» on Inicio opens its question, even behind 55 newer ones, which is
  // past the first page of Preguntas.
  runSql(
    `WITH asked AS (
       INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body, created_at)
       SELECT c.workspace_id, c.id, 1000 + n, 'guest',
              CASE WHEN n <= 3 THEN '¿Hay secadora de ropa?' ELSE '¿Pregunta número ' || n || '?' END,
              now() - CASE WHEN n <= 3 THEN interval '5 days' ELSE n * interval '1 minute' END
         FROM (SELECT id, workspace_id FROM conversation WHERE property_id = $1 LIMIT 1) c,
              generate_series(1, 58) n
       RETURNING id, workspace_id, conversation_id, created_at)
     INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, classification,
       decision, reason, created_at)
     SELECT workspace_id, conversation_id, id, '{"topic": "other"}', 'held', 'not_confident', created_at
       FROM asked`,
    [guide.propertyId],
  );
  await page.goto("/es/home");
  const todos = page.getByRole("region", { name: "Por hacer" });
  await todos.getByRole("link").filter({ hasText: "secadora" }).first().click();
  await expect(page).toHaveURL(/\/questions\?question=/);
  const dryer = page.locator(".question-card").filter({ hasText: "¿Hay secadora de ropa?" });
  await expect(dryer.getByLabel("Respuesta")).toBeVisible();
  await expect(dryer).toBeInViewport();
});

/**
 * Spec 035 R11 (T036): the same question asked three times in two houses is one group,
 * «3 veces · 2 casas», answered once into the block of that kind in each house; another group is
 * ticked and discarded after one confirmation. Fake model; fictional data.
 */
test("Preguntas: a repeated question is one group with one answer", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("host-question-groups"));
  const colibri = await publishGuide(page);
  const tucan = await publishGuide(page, { name: "Casa Tucán" });

  const asked: [typeof colibri, string][] = [
    [colibri, "¿Tienen un adaptador?"],
    [tucan, "¿tienen un adaptador"],
    [tucan, "¿Tienen  un adaptador?"],
    [colibri, "¿Hay bicicletas?"],
    [colibri, "¿Hay toallas de playa?"],
  ];
  for (const [house, question] of asked) {
    const visitor = await browser.newContext({
      locale: "es-CR",
      viewport: { width: 390, height: 844 },
    });
    const guest = await visitor.newPage();
    await guest.goto(await propertyLink(page, house));
    await openChat(guest);
    await sendChatMessage(guest, question);
    await expect(guest.getByRole("dialog").locator(".chat-msg-assistant").last()).toContainText(
      "No encuentro esto en la guía",
      { timeout: 15_000 },
    );
    await visitor.close();
  }

  await expect(async () => {
    await page.goto("/es/questions");
    await expect(page.getByRole("button", { name: "Pendientes (5)" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
  const adapter = page.locator(".question-group").filter({ hasText: "adaptador" });
  await expect(adapter).toContainText("3 veces · 2 casas");
  await expect(page.locator(".question-card")).toHaveCount(3);
  await expectNoViolationsAtBothSizes(page, "Preguntas with a group");

  // The tick box's tap area is its 44 px label, not the 20 px box (WCAG 2.5.8).
  const pickBox = await page.locator(".question-pick").first().boundingBox();
  expect(pickBox?.width).toBeGreaterThanOrEqual(24);
  expect(pickBox?.height).toBeGreaterThanOrEqual(24);

  // A ticked question settled on its own card leaves the selection (auditor NIT 2 on #128).
  const towels = page.locator(".question-card").filter({ hasText: "toallas" });
  await page.getByLabel("Seleccionar: ¿Hay toallas de playa?").check();
  await expect(page.locator(".question-bulk")).toContainText("1 seleccionada");
  await towels.getByRole("button", { name: "Descartar" }).click();
  await expect(towels.getByText("Descartada")).toBeVisible();
  await expect(page.locator(".question-bulk")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pendientes (4)" })).toBeVisible();

  // «Descartar» on the ticked group asks once.
  await page.getByLabel("Seleccionar: ¿Hay bicicletas?").check();
  await page.locator(".question-bulk").getByRole("button", { name: "Descartar" }).click();
  const confirm = page.getByRole("dialog");
  await expect(confirm).toContainText("¿Descartar 1 pregunta?");
  await confirm.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByText("1 pregunta descartada.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pendientes (3)" })).toBeVisible();

  // One answer reaches both houses and settles the three questions.
  await adapter.getByRole("button", { name: "Responder" }).click();
  await expect(adapter.getByText(/bloque elegido en cada casa/)).toBeVisible();
  await adapter.getByLabel("Bloque de la guía").selectOption({ index: 0 });
  await adapter.getByLabel("Respuesta").fill("Sí, hay un adaptador en la gaveta de la entrada.");
  await adapter.getByRole("button", { name: "Guardar en la guía" }).click();
  await expect(page.getByText("Respuesta agregada en 2 casas.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pendientes (0)" })).toBeVisible();
  await expect(page.getByText("No hay preguntas pendientes.")).toBeVisible();
  await page.getByRole("button", { name: "Resueltas" }).click();
  await expect(page.locator(".question-card")).toHaveCount(5);
});
