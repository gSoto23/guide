import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";
import { roomForTeam } from "../helpers/db";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";

/**
 * Spec 032c US2 (quickstart 4 and 5, T027): «Ajustes» is one page. The owner saves the tone, the
 * instructions and the urgent phone with one «Guardar ajustes», invites an invitado from «Equipo»,
 * and every old settings address lands on its card or on «Espacio de trabajo» in «Cuenta». The
 * invitado reads the Asistente card and gets no Plan or Equipo; Extras shows them the channels.
 * Fictional data.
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

  // The page: its subtitle, the three cards, and the Cuenta and Seguridad rows.
  await page.goto("/es/settings");
  await expect(page.getByText("Asistente, plan, equipo, cuenta y seguridad")).toBeVisible();
  const assistant = page.getByRole("region", { name: "Asistente", exact: true });
  await expect(page.getByRole("region", { name: "Plan", exact: true })).toContainText(
    "Respuestas de IA",
  );
  await expect(page.getByRole("region", { name: "Equipo", exact: true })).toBeVisible();
  await expect(page.locator(".settings-row")).toHaveText([/Cuenta/, /Seguridad/]);
  await expect(assistant.getByText(/^El chat responde solo con lo que está en la guía\./)).toBeVisible();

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

  // Old addresses land on their card, or on «Espacio de trabajo» in «Cuenta».
  for (const [path, card] of [
    ["/es/settings/assistant", "asistente"],
    ["/es/settings/plan", "plan"],
    ["/es/settings/members", "equipo"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/es/settings#${card}$`));
    await expect(page.locator(`#${card}`)).toBeInViewport();
  }
  await page.goto("/es/settings/workspace");
  await expect(page).toHaveURL(/\/es\/settings\/account#espacio$/);
  await expect(page.getByRole("heading", { name: "Espacio de trabajo", level: 2 })).toBeInViewport();
  await expectNoViolations(page, "«Cuenta» with «Espacio de trabajo»");

  // «Equipo»: invite an invitado.
  const agentEmail = uniqueEmail("settings-agent");
  await roomForTeam(page);
  await page.goto("/es/settings#equipo");
  const team = page.getByRole("region", { name: "Equipo", exact: true });
  await expect(team.getByText(/No ve los códigos de acceso ni Ganancias/)).toBeVisible();
  await team.getByLabel("Email", { exact: true }).fill(agentEmail);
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
  await agent.getByLabel("Tu email").fill(agentEmail);
  await agent.getByRole("button", { name: "Enviarme un código" }).click();
  await waitForSubject(agentEmail, "Tu código de Guidesk");
  await agent.getByLabel("Código").fill(await latestCodeFor(agentEmail));
  await agent.getByRole("button", { name: "Entrar" }).click();
  await agent.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(agent.getByText(/Ya formas parte de/)).toBeVisible();

  await agent.goto("/es/settings");
  const readOnly = agent.getByRole("region", { name: "Asistente", exact: true });
  await expect(
    readOnly.getByText("Solo propietarios y administradores pueden cambiar estos ajustes."),
  ).toBeVisible();
  await expect(readOnly.getByRole("radio", { name: "Formal", exact: true })).toBeDisabled();
  await expect(readOnly.getByRole("button", { name: "Guardar ajustes" })).toHaveCount(0);
  await expect(agent.getByRole("region", { name: "Plan", exact: true })).toHaveCount(0);
  await expect(agent.getByRole("region", { name: "Equipo", exact: true })).toHaveCount(0);
  await expectNoViolations(agent, "«Ajustes», invitado");

  await agent.goto("/es/extras");
  const summary = agent.getByRole("region", { name: "Cómo te llegan los pedidos" });
  await expect(summary).toContainText("+50688885555");
  await expect(summary.getByRole("link", { name: "Cambiar en Ajustes" })).toBeVisible();
  await context.close();
});
