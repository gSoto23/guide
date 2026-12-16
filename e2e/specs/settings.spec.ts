import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";

/**
 * Spec 032c US2 (quickstart 4 and 5, T027) and spec 036a US3: «Ajustes» is a list of sections,
 * each on its own page. The owner saves the tone, the instructions and the urgent phone with one
 * «Guardar ajustes» from the bar at the foot of the screen, invites an invitado from «Equipo», and
 * every old settings address lands on its page or on «Espacio de trabajo» in «Cuenta». The
 * invitado reads Asistente and gets no Plan or Equipo; Extras shows them the channels. Fictional
 * data.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

test("quickstart 4 and 5: «Ajustes» for an owner and an invitado", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("settings-owner"));

  // The list: its subtitle and the five sections, each opening its page.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/settings");
  await expect(page.getByText("Asistente, plan, equipo, cuenta y seguridad")).toBeVisible();
  await expect(page.locator(".settings-row")).toHaveText([
    /Asistente.*Tono, instrucciones y a quién avisar\./,
    /Plan/,
    /Equipo/,
    /Cuenta/,
    /Seguridad/,
  ]);
  await expectNoViolations(page, "«Ajustes», the list");
  await page.locator(".settings-row").filter({ hasText: "Plan" }).click();
  await expect(page).toHaveURL(/\/es\/settings\/plan$/);
  await expect(page.getByRole("region", { name: "Plan", exact: true })).toContainText(
    "Respuestas de IA",
  );
  await page.locator(".back-link").click();
  await expect(page).toHaveURL(/\/es\/settings$/);
  await page.locator(".settings-row").filter({ hasText: "Asistente" }).click();
  const assistant = page.getByRole("region", { name: "Asistente", exact: true });
  await expect(assistant.getByText(/^El chat responde solo con lo que está en la guía\./)).toBeVisible();

  // «Guardar ajustes» stays at the foot of the screen, above the tab bar, while the form is in view.
  const save = assistant.getByRole("button", { name: "Guardar ajustes" });
  await expect(save).toBeInViewport();
  const bar = await page.locator(".bottom-bar").boundingBox();
  const saveBox = await save.boundingBox();
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(bar!.y);
  await page.setViewportSize({ width: 1280, height: 900 });

  // One save sends the assistant's settings and the contacts; a reload keeps them.
  await assistant.getByRole("radio", { name: "Formal", exact: true }).check();
  await assistant.getByLabel("Instrucciones", { exact: true }).fill("Sugiere caminar a la playa.");
  await assistant.getByLabel("Teléfono para urgencias").fill("8888 5555");
  await assistant.getByRole("button", { name: "Guardar ajustes" }).click();
  await expect(assistant.getByText("Ajustes guardados.")).toBeVisible();
  await page.reload();
  await expect(assistant.getByRole("radio", { name: "Formal", exact: true })).toBeChecked();
  await expect(assistant.getByLabel("Instrucciones", { exact: true })).toHaveValue(
    "Sugiere caminar a la playa.",
  );
  await expect(assistant.getByLabel("Teléfono para urgencias")).toHaveValue("+50688885555");
  await expectNoViolations(page, "«Ajustes», owner");

  // The tone is a radio group: the arrow keys move between the two options.
  await assistant.getByRole("radio", { name: "Formal", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(assistant.getByRole("radio", { name: "Cercano", exact: true })).toBeChecked();

  // Old addresses land on their page, or on «Espacio de trabajo» in «Cuenta».
  for (const [anchor, path, name] of [
    ["asistente", "assistant", "Asistente"],
    ["plan", "plan", "Plan"],
    ["equipo", "members", "Equipo"],
  ] as const) {
    await page.goto(`/es/settings#${anchor}`);
    await expect(page).toHaveURL(new RegExp(`/es/settings/${path}$`));
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  }
  await page.goto("/es/settings/workspace");
  await expect(page).toHaveURL(/\/es\/settings\/account#espacio$/);
  await expect(page.getByRole("heading", { name: "Espacio de trabajo", level: 2 })).toBeInViewport();
  await expectNoViolations(page, "«Cuenta» with «Espacio de trabajo»");

  // «Equipo»: invite an invitado.
  const agentEmail = uniqueEmail("settings-agent");
  await page.goto("/es/settings/members");
  const team = page.getByRole("region", { name: "Equipo", exact: true });
  await expect(team.getByText(/No ve los códigos de acceso ni Ganancias/)).toBeVisible();
  await team.getByLabel("Correo", { exact: true }).fill(agentEmail);
  await team.getByRole("radio", { name: /Invitado/ }).check();
  await team.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(team.getByText(`Invitación enviada a ${agentEmail}`)).toBeVisible();
  const invitePath =
    (await latestMessageTo(agentEmail)).text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  expect(invitePath, "invitation link in the email").toBeTruthy();

  // The invitado joins and reads the Asistente card only.
  const context = await browser.newContext({ locale: "es-CR" });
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

  await agent.goto("/es/settings");
  await expect(agent.locator(".settings-row")).toHaveText([/Asistente/, /Cuenta/, /Seguridad/]);
  await agent.goto("/es/settings/assistant");
  const readOnly = agent.getByRole("region", { name: "Asistente", exact: true });
  await expect(
    readOnly.getByText("Solo dueños y administradores pueden cambiar estos ajustes."),
  ).toBeVisible();
  await expect(readOnly.getByRole("radio", { name: "Formal", exact: true })).toBeDisabled();
  await expect(readOnly.getByRole("button", { name: "Guardar ajustes" })).toHaveCount(0);
  await expectNoViolations(agent, "«Ajustes», invitado");
  await agent.goto("/es/settings/members");
  await expect(agent.getByText("No tienes acceso a esta sección.")).toBeVisible();
  await expect(agent.getByRole("region", { name: "Equipo", exact: true })).toHaveCount(0);

  await agent.goto("/es/extras");
  // Only the urgent phone is set, which takes no requests.
  await expect(agent.getByText(/^No tienes WhatsApp ni correo activos para los pedidos/)).toBeVisible();
  await expect(agent.getByRole("link", { name: "Cambiar en Ajustes" })).toBeVisible();
  await context.close();
});
