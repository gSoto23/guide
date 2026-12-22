import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";
import { workspaceIdOf } from "../helpers/db";
import { signInAsStaff } from "../helpers/staff";

/**
 * Feature 011 US3 and US4 (quickstart 3 and 4, T019), with plans per property (spec 034a US1, US2):
 * staff move a Free house to Business at a volume price from «Cuentas y planes»; «Plan» in Ajustes
 * shows each house's plan and price, the total, the replies of the mix with their renewal and the
 * price of each plan (spec 039); the house grid shows the pill; the security log shows the change
 * by Guidesk; an agent can't open the plan. Fictional data.
 */
test("quickstart 3 and 4: plans set by staff, «Plan» and the house pills", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("plan-us4"));
  const house = "Casa Plan Cuatro";
  await publishGuide(page, { name: house });
  const workspaceId = await workspaceIdOf(page);

  // Spec 036a: «Plan» is a page of «Ajustes».
  await page.goto("/es/settings/plan");
  const card = page.getByRole("region", { name: "Plan", exact: true });
  await expect(card.getByText("Plan de cada propiedad")).toBeVisible();
  // Spec 034b: the owner sees each house's plan as a list they can change.
  const plan = card.getByLabel(`Plan de ${house}`);
  const row = card.locator(".plan-house").filter({ hasText: house });
  const total = card.getByRole("region", { name: "Total al mes" });
  // Spec 039: the month's name follows, «Respuestas de IA, diciembre».
  const replies = card.getByRole("region", { name: /^Respuestas de IA, / });
  const prices = card.getByRole("region", { name: "Precio al mes, por casa" });
  await expect(plan).toHaveValue("free");
  // Spec 039 FR-111: Free's replies are for all time, «50 respuestas en total · USD 0».
  await expect(row).toContainText("50 respuestas en total · USD\u00a00");
  await expect(total).toContainText("USD 0");
  // Spec 034b B6: the pilot charges nothing, and the total says so.
  await expect(total).toContainText("Durante el piloto no se cobra.");
  await expect(replies).toContainText("0 de 50");
  await expect(total).toContainText("1 casa.");
  // Spec 039: «Cómo se calcula» is gone (founder 2026-12-21); the price list says what each plan
  // costs and gives.
  await expect(card.getByRole("button", { name: /^Cómo se calcula/ })).toHaveCount(0);
  await expect(prices).toContainText("50 respuestas en total");
  await expect(prices).toContainText("Hasta 2 casas por cuenta");
  await expect(prices).toContainText("USD 10");

  const staffContext = await browser.newContext({ locale: "es-CR" });
  const staff = await staffContext.newPage();
  await signInAsStaff(staff, "plan-us4-staff");
  const opened = await staff.request.get(`/api/v1/admin/accounts/${workspaceId}`);
  const account = (await opened.json()) as { houses: { id: string }[]; changedAt: string | null };
  const changed = await staff.request.put(`/api/v1/admin/accounts/${workspaceId}/plan`, {
    data: {
      properties: [{ propertyId: account.houses[0]!.id, plan: "business" }],
      aiReplies: null,
      proPriceCents: null,
      businessPriceCents: 800,
      extraPropertyPlan: "business",
      note: "e2e pilot partner",
      expectedChangedAt: account.changedAt,
    },
  });
  expect(changed.status(), await changed.text()).toBe(200);
  await staffContext.close();
  await page.reload();
  await expect(plan).toHaveValue("business");
  await expect(row).toContainText("USD 8 al mes");
  await expect(total).toContainText("USD 8");
  await expect(card.getByText("Precios por volumen acordados con Guidesk.")).toBeVisible();
  // One Business house: 200 replies, and no Free house so no Free 50 (spec 034a FR-006).
  await expect(replies).toContainText("0 de 200");
  // The renewal is next month's 1st in Costa Rica, as a date only (spec 035 FR-038).
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .split("-")
    .map(Number) as [number, number];
  const nextMonth = new Intl.DateTimeFormat("es", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month, 1)),
  );
  await expect(replies).toContainText(
    `Se renuevan el 1 de ${nextMonth}. Las comparten todas tus casas.`,
  );
  // The volume price is the price list's too.
  await expect(prices).toContainText("USD 8");
  await page.goto("/es/properties");
  await expect(page.locator(".property-card").filter({ hasText: house })).toContainText(
    "Business",
  );
  await expect(page.locator(".plan-summary-card")).toContainText("USD 8 al mes");
  await expect(page.locator(".plan-summary-card")).toContainText("Durante el piloto no se cobra.");

  await page.goto("/es/settings/security-log");
  // Plain names, never the event's code (founder 2026-12-16).
  await expect(page.getByText("Plan cambiado", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/[a-z]\.[a-z]+_[a-z]/);
  await expect(page.getByText(/· Guidesk/).first()).toBeVisible();

  // An agent joins (no seat limit since spec 034a) and can't see the plans.
  const agentEmail = uniqueEmail("plan-us4-agent");
  await page.goto("/es/settings/members");
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  await page.getByLabel("Correo", { exact: true }).fill(agentEmail);
  await page.getByRole("radio", { name: /Invitado/ }).check();
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(/^Invitación enviada a /)).toBeVisible();
  const { text } = await latestMessageTo(agentEmail);
  const invitePath = text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const agent = await context.newPage();
  await agent.goto(invitePath);
  await agent.getByRole("button", { name: "Continuar" }).click();
  await agent.getByLabel("Tu correo").fill(agentEmail);
  await agent.getByRole("button", { name: "Enviarme un código" }).click();
  await waitForSubject(agentEmail, "Tu código de Guidesk");
  await agent.getByLabel("Código").fill(await latestCodeFor(agentEmail));
  await agent.getByRole("button", { name: "Entrar" }).click();
  await agent.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(agent.getByText(/Ya formas parte de/)).toBeVisible();
  // An invitado gets no Plan, and «Ajustes» doesn't list Plan or Equipo for them.
  await agent.goto("/es/settings/plan");
  await expect(agent.getByText("No tienes acceso a esta sección.")).toBeVisible();
  await expect(agent.getByRole("region", { name: "Plan", exact: true })).toHaveCount(0);
  await agent.goto("/es/settings");
  await expect(agent.locator(".setting-more > .setting-text > strong")).toHaveText([
    "Asistente",
    "Contactos y avisos",
    "Espacio de trabajo",
    "Mi cuenta",
    "Seguridad",
  ]);
  await expect(agent.locator(".plan-banner")).toHaveCount(0);
  await context.close();
});
