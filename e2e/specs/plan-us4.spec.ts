import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";
import { workspaceIdOf } from "../helpers/db";
import { signInAsStaff } from "../helpers/staff";

/**
 * Feature 011 US3 and US4 (quickstart 3 and 4, T019): staff move a Free workspace to Business from
 * «Cuentas y planes» (spec 027 US6, which replaced the founder's tool); the Plan card shows the
 * plan, unlimited properties and seats, the AI allowance with its renewal, the workspace ID, and the
 * security log shows the change by Guidesk; an agent can't open the screen. Fictional data.
 */
test("quickstart 3 and 4: the plan set by staff and the Plan and limits screen", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("plan-us4"));
  await publishGuide(page);
  const workspaceId = await workspaceIdOf(page);

  // Spec 032c: the Plan card of «Ajustes».
  await page.goto("/es/settings");
  const card = page.getByRole("region", { name: "Plan", exact: true });
  await expect(card.getByText("Plan Free")).toBeVisible();
  await expect(page.locator(".bar-row").filter({ hasText: "Propiedades activas" })).toContainText(
    "1 de 2",
  );
  await expect(page.locator(".bar-row").filter({ hasText: "Asientos" })).toContainText("1 de 1");
  await card.getByText("Detalles del plan").click();
  await expect(card.getByText(workspaceId)).toBeVisible();

  const staffContext = await browser.newContext({ locale: "es-CR" });
  const staff = await staffContext.newPage();
  await signInAsStaff(staff, "plan-us4-staff");
  const changed = await staff.request.put(`/api/v1/admin/accounts/${workspaceId}/plan`, {
    data: {
      plan: "business",
      custom: { properties: null, seats: null, aiReplies: null },
      note: "e2e pilot partner",
      expected: { plan: "free", custom: { properties: null, seats: null, aiReplies: null } },
    },
  });
  expect(changed.status(), await changed.text()).toBe(200);
  await staffContext.close();
  await page.reload();
  await expect(card.getByText("Plan Business")).toBeVisible();
  await expect(page.locator(".bar-row").filter({ hasText: "Propiedades activas" })).toContainText(
    "1 · sin límite",
  );
  // Business: 300 replies per active property, at least 1,000 (feature 019).
  await expect(page.locator(".bar-row").filter({ hasText: "Respuestas de IA" })).toContainText(
    "0 de 1000 este mes",
  );
  await expect(page.getByText(/300 por propiedad activa/)).toBeVisible();
  await expect(page.getByText(/Se renuevan el/)).toBeVisible();

  await page.goto("/es/settings/security-log");
  await expect(page.getByText("workspace.plan_changed")).toBeVisible();
  await expect(page.getByText(/· Guidesk/).first()).toBeVisible();

  // An agent joins (Business has room) and can't see the plan.
  const agentEmail = uniqueEmail("plan-us4-agent");
  await page.goto("/es/settings#equipo");
  await page.getByLabel("Email", { exact: true }).fill(agentEmail);
  await page.getByRole("radio", { name: /Invitado/ }).check();
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(/Invitación enviada/)).toBeVisible();
  const { text } = await latestMessageTo(agentEmail);
  const invitePath = text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const agent = await context.newPage();
  await agent.goto(invitePath);
  await agent.getByRole("button", { name: "Continuar" }).click();
  await agent.getByLabel("Tu email").fill(agentEmail);
  await agent.getByRole("button", { name: "Enviarme un código" }).click();
  await waitForSubject(agentEmail, "Tu código de Guidesk");
  await agent.getByLabel("Código").fill(await latestCodeFor(agentEmail));
  await agent.getByRole("button", { name: "Entrar" }).click();
  await agent.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(agent.getByText(/Ya formas parte de/)).toBeVisible();
  // An invitado reads the Asistente card and gets no Plan or Equipo, even from the old address.
  await agent.goto("/es/settings/plan");
  await expect(agent).toHaveURL(/\/es\/settings#plan$/);
  await expect(
    agent.getByText("Solo propietarios y administradores pueden cambiar estos ajustes."),
  ).toBeVisible();
  await expect(agent.getByRole("region", { name: "Plan", exact: true })).toHaveCount(0);
  await expect(agent.getByRole("region", { name: "Equipo", exact: true })).toHaveCount(0);
  await expect(agent.locator(".plan-banner")).toHaveCount(0);
  await context.close();
});
