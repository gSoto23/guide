import { expect, test, type Page } from "@playwright/test";
import { runSql, setPlans, workspaceIdOf } from "../helpers/db";
import { addMember } from "../helpers/benefits";
import { publishGuide, signIn } from "../helpers/guest";
import { expectFits, LAYOUT_WIDTHS } from "../helpers/layout";
import { expectNoViolations } from "../helpers/staff";

/**
 * «Ajustes» as approved on 2026-12-16 (founder; spec 036a FR-016 to FR-018, FR-032): every section,
 * for an owner and an invitado, at every width and in both languages, with its editors open; the
 * list beside the section from 1024 px with nothing to go back to; every control at least 44 px
 * tall; Seguridad's two sessions and short log; and the full warning before deleting an account.
 * Fictional data.
 */
const SECTIONS = ["assistant", "contacts", "plan", "members", "workspace", "account", "security"];

/** Emails of an everyday length: the helpers' own are wider than a phone's row. */
const run = Date.now() % 1_000_000;
const emailOf = (name: string) => `${name}${run}@example.com`;

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".skeleton:visible")).toHaveCount(0);
  await expect(page.getByText(/^(Comprobando|Checking)…$/)).toHaveCount(0);
}

/** A member with an account: they sign in once, and then belong to the workspace. */
async function member(page: Page, workspaceId: string, role: "admin" | "agent"): Promise<string> {
  const email = emailOf(role);
  await signIn(page, email);
  addMember(workspaceId, email, role);
  return email;
}

test("every section of «Ajustes» at every width, for an owner and an invitado", async ({
  page,
  browser,
}) => {
  test.setTimeout(600_000);
  const email = emailOf("mariana");
  await signIn(page, email);
  await publishGuide(page, { name: "Casa Colibrí frente al mar de Santa Teresa" });
  await publishGuide(page, { name: "Villa Mar" });
  const workspaceId = await workspaceIdOf(page);
  setPlans(workspaceId, { houses: "pro" });
  const adminContext = await browser.newContext({ locale: "es-CR" });
  await member(await adminContext.newPage(), workspaceId, "admin");
  await adminContext.close();
  const agentContext = await browser.newContext({ locale: "es-CR" });
  const agent = await agentContext.newPage();
  await member(agent, workspaceId, "agent");
  await page.request.post(`/api/v1/workspaces/${workspaceId}/invitations`, {
    data: { email: emailOf("valentina"), role: "agent" },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  // Three more devices, so «Ver las {n} restantes» has something behind it.
  runSql(
    `INSERT INTO session (id, token, user_id, expires_at, device_label, approx_location, updated_at)
     SELECT gen_random_uuid()::text, gen_random_uuid()::text, u.id, now() + interval '7 days',
            'Safari', 'San José, CR', now() - make_interval(hours => n)
       FROM "user" u, generate_series(1, 3) n WHERE lower(u.email) = lower($1)`,
    [email],
  );

  for (const width of LAYOUT_WIDTHS) {
    const wide = width >= 1024;
    await page.setViewportSize({ width, height: wide ? 900 : 844 });
    for (const locale of width === 320 || width === 1440 ? ["es", "en"] : ["es"]) {
      await open(page, `/${locale}/settings`);
      await expectFits(page, `Ajustes ${locale} ${width}`);
      await expect(page.locator(".settings-sidebar")).toBeVisible({ visible: wide });
      for (const section of SECTIONS) {
        await open(page, `/${locale}/settings/${section}`);
        const where = `${section} ${locale} ${width}`;
        // The way back is for phones: from 1024 px the list is beside the section.
        await expect(page.locator(".back-link:visible"), where).toHaveCount(wide ? 0 : 1);
        for (const row of await page.locator("button.setting-more[aria-expanded]").all()) {
          await row.click();
        }
        await expectFits(page, where, { allowLong: [workspaceId] });
        const small = await page
          .locator(".settings-main :is(.setting-rows, .setting-group-head, .page-header-action)")
          .locator("button, select, .switch, a.setting-more")
          .evaluateAll((controls) =>
            controls
              .filter((control) => control.checkVisibility())
              .map((control) => [control.textContent, control.getBoundingClientRect().height])
              .filter(([, height]) => Number(height) < 44),
          );
        expect(small, `${where}: controls under 44 px`).toEqual([]);
      }
    }
  }

  // From 1024 px the first section opens at once: no phone list first, nor a title that changes.
  await page.addInitScript(() => {
    const seen = new Set<string>();
    (window as unknown as { seen: Set<string> }).seen = seen;
    const look = () => {
      for (const title of document.querySelectorAll("main h1")) {
        if (title.checkVisibility({ visibilityProperty: true })) seen.add(title.textContent);
      }
      if (document.querySelector("main .setting-group > .settings-group-title")) seen.add("list");
      requestAnimationFrame(look);
    };
    look();
  });
  await open(page, "/es/settings");
  await expect(page.getByRole("heading", { name: "Asistente", level: 1 })).toBeVisible();
  await expect(page.locator('.settings-nav-link[aria-current="page"]')).toHaveText("Asistente");
  expect(
    await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]),
  ).toEqual(["Asistente"]);

  for (const width of [375, 1440]) {
    await agent.setViewportSize({ width, height: 844 });
    for (const path of ["", "/contacts", "/workspace", "/members", "/security"]) {
      await open(agent, `/es/settings${path}`);
      await expectFits(agent, `invitado ${path || "Ajustes"} ${width}`);
    }
  }
  await agentContext.close();

  // Each editor, where there is least room for it.
  await page.setViewportSize({ width: 320, height: 844 });
  for (const [section, button] of [
    ["contacts", "Agregar Teléfono para urgencias"],
    ["contacts", "Agregar Pedidos por WhatsApp"],
    ["workspace", "Cambiar Nombre"],
    ["workspace", "Transferir Transferir la propiedad"],
    ["account", "Cambiar Correo"],
    ["members", "Invitar"],
  ] as const) {
    await open(page, `/es/settings/${section}`);
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator(".settings-main :is(input, select):focus")).toHaveCount(1);
    await expectFits(page, `${button} at 320`);
  }

  // Seguridad: this device and the most recent one, the rest on request, the bulk action in view.
  await open(page, "/es/settings/security");
  const sessions = page.getByRole("region", { name: "Sesiones abiertas" });
  const devices = sessions.locator(".setting-row:not(.setting-row-more)");
  await expect(devices).toHaveCount(2);
  await expect(devices.first()).toContainText("Este dispositivo");
  await expect(sessions.getByRole("button", { name: "Cerrar las demás" })).toBeVisible();
  await sessions.getByRole("button", { name: "Ver las 2 restantes" }).click();
  await expect(devices).toHaveCount(4);
  await sessions.getByRole("button", { name: "Ver menos" }).click();
  await expect(devices).toHaveCount(2);
  const log = page.getByRole("region", { name: "Registro de seguridad" });
  await expect(log.getByText("Guía publicada", { exact: true })).toBeVisible();
  await expect(log).toContainText("2 veces");
  // The whole log keeps every event with its time.
  await log.getByRole("link", { name: "Ver todo el registro" }).click();
  await expect(page).toHaveURL(/\/es\/settings\/security-log$/);
  await expect(page.getByText("Guía publicada", { exact: true })).toHaveCount(2);

  // «Mi cuenta»: the whole warning comes with the question, and nothing happens on «Cancelar».
  await open(page, "/es/settings/account");
  await page.getByRole("button", { name: /^Eliminar mi cuenta/ }).click();
  const sure = page.getByRole("dialog", { name: "¿Seguro? Tu cuenta se eliminará en 30 días." });
  await expect(sure).toContainText("sus ganancias sin pagar no se pagarán");
  await expectNoViolations(page, "deleting the account");
  await sure.getByRole("button", { name: "Cancelar" }).click();
  await expect(sure).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Mi cuenta", level: 1 })).toBeVisible();
});
