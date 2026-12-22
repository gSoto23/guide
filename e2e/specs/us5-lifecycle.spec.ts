import { expect, test, type Browser, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";

/** Quickstart V15, V16, and V17 (spec 001 US5, T091). */
function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  return context.newPage();
}

async function signIn(page: Page, email: string, from = "/es/sign-in") {
  if (from) await page.goto(from);
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("V15–V17: removal, the owner leaving, and deletion with restore", async ({ browser }) => {
  const ownerEmail = uniqueEmail("owner-v15");
  const agentEmail = uniqueEmail("agent-v15");
  const workspaceName = `Casa V17 ${Date.now().toString().slice(-6)}`;

  const owner = await newPage(browser);
  await signIn(owner, ownerEmail);
  await expect(owner).toHaveURL(/\/es\/onboarding/);

  // Rename the workspace so it can be typed later, in its own section since 2026-12-16.
  await owner.goto("/es/settings/workspace");
  await owner.getByRole("button", { name: "Cambiar Nombre" }).click();
  await expect(owner.getByLabel("Nuevo nombre")).toBeFocused();
  await owner.getByLabel("Nuevo nombre").fill(workspaceName);
  await owner.getByRole("button", { name: "Guardar" }).click();
  await expect(owner.getByText("Nombre guardado.")).toBeVisible();

  // Invite an agent, who joins from the link.
  await owner.goto("/es/settings#equipo");
  await owner.getByRole("button", { name: "Invitar", exact: true }).click();
  await owner.getByLabel("Correo", { exact: true }).fill(agentEmail);
  await owner.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(owner.getByText(`Invitación enviada a ${agentEmail}`)).toBeVisible();
  const { text } = await latestMessageTo(agentEmail);
  const invitePath = text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  const agent = await newPage(browser);
  await agent.goto(invitePath);
  await agent.getByRole("button", { name: "Continuar" }).click();
  await signIn(agent, agentEmail, "");
  await agent.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(agent.getByText(/Ya formas parte de/)).toBeVisible();
  const me = (await (await agent.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };

  // V15: the owner removes the agent, who loses access on the next request.
  await owner.reload();
  await owner.getByRole("button", { name: `Más acciones para ${agentEmail}` }).click();
  await owner.getByRole("menuitem", { name: "Quitar" }).click();
  // The app's own confirmation (spec 032c FR-026).
  await owner.getByRole("dialog").getByRole("button", { name: "Quitar" }).click();
  await expect(owner.getByText("ya no forma parte del espacio de trabajo")).toBeVisible();
  expect((await agent.request.get(`/api/v1/workspaces/${me.lastWorkspaceId}`)).status()).toBe(404);
  // Spec 041: with no workspace left there is no switcher; Inicio offers to create one.
  await agent.goto("/es/home");
  await expect(
    agent.getByRole("heading", { level: 1, name: "Todavía no tienes propiedades aquí" }),
  ).toBeVisible();
  await expect(agent.getByTestId("current-workspace")).toHaveCount(0);
  await expect(agent.getByRole("button", { name: "Crear espacio" })).toHaveClass(/button-primary/);

  // V16: the owner can't leave before transferring ownership.
  await owner.goto("/es/settings/account#espacio");
  await expect(owner).toHaveURL(/\/es\/settings\/workspace$/);
  await expect(owner.getByText("Como dueño, primero transfiere la propiedad")).toBeVisible();
  await expect(owner.getByRole("button", { name: "Salir", exact: true })).toBeDisabled();
  const leave = await owner.request.post(`/api/v1/workspaces/${me.lastWorkspaceId}/leave`);
  expect(leave.status()).toBe(409);

  // V17: delete with the typed name, members are told, and the owner restores it.
  await owner.getByRole("button", { name: /^Eliminar el espacio de trabajo/ }).click();
  await expect(owner.getByText(/después se borra para siempre/)).toBeVisible();
  const remove = owner.getByRole("button", { name: "Eliminar espacio de trabajo", exact: true });
  await expect(remove).toBeDisabled();
  await owner.getByLabel("Nombre del espacio de trabajo", { exact: true }).fill(workspaceName);
  await remove.click();
  await expect(owner.getByText(/El espacio de trabajo se eliminará el/)).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "Este espacio de trabajo se va a eliminar" }),
  ).toBeVisible();
  expect(await waitForSubject(ownerEmail, "se eliminará")).toContain(workspaceName);
  await owner.getByRole("button", { name: "Restaurar espacio de trabajo" }).click();
  await expect(owner.getByText("Espacio de trabajo restaurado.")).toBeVisible();
});
