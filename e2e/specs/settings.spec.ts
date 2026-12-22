import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";
import { expectNoViolations } from "../helpers/staff";

/**
 * Spec 032c US2 (quickstart 4 and 5, T027) and spec 036a US3 in the groups of 2026-12-16: «Ajustes»
 * lists the workspace's sections and the person's own. The owner saves the tone and the
 * instructions with «Guardar ajustes» from the bar at the foot of the screen, and who to alert in
 * «Contactos y avisos» without touching them; invites an invitado from «Equipo»; and every old
 * settings address lands on its section. The invitado reads Asistente and «Contactos y avisos»,
 * only leaves in «Espacio de trabajo», and gets no Plan or Equipo. Fictional data.
 */
test("quickstart 4 and 5: «Ajustes» for an owner and an invitado", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const ownerEmail = uniqueEmail("settings-owner");
  await signIn(page, ownerEmail);

  // The list on a phone: two groups, each section opening its page.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/settings");
  const names = page.locator(".setting-more > .setting-text > strong");
  await expect(names).toHaveText([
    "Asistente",
    "Contactos y avisos",
    "Plan",
    "Equipo",
    "Espacio de trabajo",
    "Mi cuenta",
    "Seguridad",
  ]);
  await expect(page.getByRole("heading", { name: "Tú", level: 2 })).toBeVisible();
  await expectNoViolations(page, "«Ajustes», the list");
  await page.getByRole("link", { name: /^Plan/ }).click();
  await expect(page).toHaveURL(/\/es\/settings\/plan$/);
  await expect(page.getByRole("region", { name: "Plan", exact: true })).toContainText(
    "Respuestas de IA",
  );
  await page.getByRole("link", { name: "Ajustes", exact: true }).first().click();
  await expect(page).toHaveURL(/\/es\/settings$/);
  await page.getByRole("link", { name: /^Asistente/ }).click();
  const assistant = page.getByRole("region", { name: "Asistente", exact: true });
  await expect(assistant.getByText(/^El chat responde solo con lo que está en la guía\./)).toBeVisible();

  // «Guardar ajustes» stays at the foot of the screen, above the tab bar, while the form is in view.
  const save = assistant.getByRole("button", { name: "Guardar ajustes" });
  await expect(save).toBeInViewport();
  const bar = await page.locator(".bottom-bar").boundingBox();
  const saveBox = await save.boundingBox();
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(bar!.y);
  await page.setViewportSize({ width: 1280, height: 900 });

  // One save sends the tone and the instructions; a reload keeps them.
  const instructions = assistant.getByLabel("Instrucciones", { exact: true });
  await assistant.getByRole("radio", { name: "Formal", exact: true }).check();
  await instructions.fill("Sugiere caminar a la playa.");
  await save.click();
  await expect(assistant.getByText("Ajustes guardados.")).toBeVisible();
  await page.reload();
  await expect(assistant.getByRole("radio", { name: "Formal", exact: true })).toBeChecked();
  await expect(instructions).toHaveValue("Sugiere caminar a la playa.");
  await expectNoViolations(page, "«Asistente», owner");

  // The tone is a radio group: the arrow keys move between the two options.
  await assistant.getByRole("radio", { name: "Formal", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(assistant.getByRole("radio", { name: "Cercano", exact: true })).toBeChecked();

  // Who to alert is saved by the same address, and neither page undoes the other's.
  const settings = async () => {
    const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
    const answer = await page.request.get(`/api/v1/workspaces/${me.lastWorkspaceId}/assistant`);
    return (await answer.json()) as {
      tone: string;
      instructions: { text: string } | null;
      contacts: { mode: string; memberIds?: string[] };
    };
  };
  await page.goto("/es/settings/contacts");
  const contacts = page.getByRole("region", { name: "Contactos y avisos", exact: true });
  const audience = contacts.getByRole("combobox", { name: "A quién avisar" });
  await audience.selectOption({ label: "Algunas personas" });
  await contacts.getByRole("checkbox").first().check();
  await contacts.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(contacts.getByText("Guardado.")).toBeVisible();
  await expect(audience).toHaveValue("selected");
  const afterContacts = await settings();
  expect(afterContacts).toMatchObject({
    tone: "formal",
    instructions: { text: "Sugiere caminar a la playa." },
    contacts: { mode: "selected" },
  });
  expect(afterContacts.contacts.memberIds).toHaveLength(1);
  await page.goto("/es/settings/assistant");
  await assistant.getByRole("radio", { name: "Cercano", exact: true }).check();
  await save.click();
  await expect(assistant.getByText("Ajustes guardados.")).toBeVisible();
  expect(await settings()).toMatchObject({ tone: "casual", contacts: { mode: "selected" } });
  await page.goto("/es/settings/contacts");
  await audience.selectOption({ label: "Todo el equipo" });
  await expect(contacts.getByText("Guardado.")).toBeVisible();
  expect(await settings()).toMatchObject({ tone: "casual", contacts: { mode: "all" } });

  // Old addresses land on their section.
  for (const [old, path, name] of [
    ["/es/settings#asistente", "assistant", "Asistente"],
    ["/es/settings#plan", "plan", "Plan"],
    ["/es/settings#equipo", "members", "Equipo"],
    ["/es/settings/account#espacio", "workspace", "Espacio de trabajo"],
  ] as const) {
    await page.goto(old);
    await expect(page).toHaveURL(new RegExp(`/es/settings/${path}$`));
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  }

  // «Equipo»: «Invitar» opens the form; the invitation waits in the list with its own menu.
  const agentEmail = uniqueEmail("settings-agent");
  await page.goto("/es/settings/members");
  const team = page.getByRole("region", { name: "Equipo", exact: true });
  await expect(team.getByText(/No ve los códigos de acceso ni Ganancias/)).toBeVisible();
  await team.getByRole("button", { name: "Invitar", exact: true }).click();
  await expect(team.getByLabel("Correo", { exact: true })).toBeFocused();
  await team.getByLabel("Correo", { exact: true }).fill(agentEmail);
  await team.getByRole("radio", { name: /Invitado/ }).check();
  await team.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(team.getByText(`Invitación enviada a ${agentEmail}`)).toBeVisible();
  const waiting = team.getByRole("listitem").filter({ hasText: agentEmail });
  await expect(waiting).toContainText("Invitación enviada, vence en 7 días");
  await waiting.getByRole("button", { name: `Más acciones para ${agentEmail}` }).click();
  await page.getByRole("menuitem", { name: "Reenviar" }).click();
  await expect(team.getByText("Reenviamos la invitación con un enlace nuevo.")).toBeVisible();

  // One that was withdrawn leaves the list for «Invitaciones anteriores».
  const other = uniqueEmail("settings-other");
  await team.getByRole("button", { name: "Invitar", exact: true }).click();
  await team.getByLabel("Correo", { exact: true }).fill(other);
  await team.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(team.getByText(`Invitación enviada a ${other}`)).toBeVisible();
  await team.getByRole("button", { name: `Más acciones para ${other}` }).click();
  await page.getByRole("menuitem", { name: "Revocar" }).click();
  await expect(team.getByText(/^Invitación revocada/)).toBeVisible();
  await expect(team.getByText(other)).toHaveCount(0);
  await team.getByRole("button", { name: /^Invitaciones anteriores/ }).click();
  await expect(team.getByText(other)).toBeVisible();
  await expectNoViolations(page, "«Equipo» with invitations");
  await expect
    .poll(async () => (await latestMessageTo(agentEmail)).text)
    .toMatch(/\/es\/invite\/[A-Za-z0-9_-]{43}/);

  // The newest link is the one that works.
  const invitePath =
    (await latestMessageTo(agentEmail)).text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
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

  // The invitado reads, and has no Plan or Equipo.
  await agent.goto("/es/settings");
  await expect(agent.locator(".setting-more > .setting-text > strong")).toHaveText([
    "Asistente",
    "Contactos y avisos",
    "Espacio de trabajo",
    "Mi cuenta",
    "Seguridad",
  ]);
  await agent.goto("/es/settings/assistant");
  const readOnly = agent.getByRole("region", { name: "Asistente", exact: true });
  const notice = "Solo dueños y administradores pueden cambiar estos ajustes.";
  await expect(readOnly.getByText(notice)).toBeVisible();
  await expect(readOnly.getByRole("radio", { name: "Formal", exact: true })).toBeDisabled();
  await expect(readOnly.getByRole("button", { name: "Guardar ajustes" })).toHaveCount(0);
  await expectNoViolations(agent, "«Asistente», invitado");
  await agent.goto("/es/settings/contacts");
  const channels = agent.getByRole("region", { name: "Contactos y avisos", exact: true });
  await expect(channels.getByText(notice)).toBeVisible();
  await expect(channels.getByText("Todo el equipo")).toBeVisible();
  await expect(channels.getByRole("switch")).toHaveCount(0);
  await expect(channels.getByRole("button")).toHaveCount(0);
  await expectNoViolations(agent, "«Contactos y avisos», invitado");
  await agent.goto("/es/settings/workspace");
  const space = agent.getByRole("region", { name: "Espacio de trabajo", exact: true });
  await expect(space.getByRole("button")).toHaveText(["Salir"]);
  await agent.goto("/es/settings/members");
  await expect(agent.getByText("No tienes acceso a esta sección.")).toBeVisible();
  await expect(agent.getByRole("region", { name: "Equipo", exact: true })).toHaveCount(0);

  await agent.goto("/es/extras");
  await expect(agent.getByText(/^No tienes WhatsApp ni correo activos para los pedidos/)).toBeVisible();
  await expect(agent.getByRole("link", { name: "Cambiar", exact: true })).toBeVisible();
  await context.close();

  // The owner makes them an admin from their menu.
  await page.goto("/es/settings/members");
  await team.getByRole("button", { name: `Más acciones para ${agentEmail}` }).click();
  await page.getByRole("menuitem", { name: "Hacer administrador" }).click();
  await expect(team.getByText(/^Ahora .* es Administrador\.$/)).toBeVisible();
  await expect(team.getByRole("listitem").filter({ hasText: agentEmail })).toContainText(
    "Administrador",
  );
  await expect(team.getByRole("listitem").filter({ hasText: ownerEmail })).toContainText("Tú");
});
