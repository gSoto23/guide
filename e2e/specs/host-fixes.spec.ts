import { expect, test, type Locator, type Page } from "@playwright/test";
import { runSql, workspaceIdOf } from "../helpers/db";
import { addMember } from "../helpers/benefits";
import { LOCKBOX, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectFits } from "../helpers/layout";
import { expectNoViolations } from "../helpers/staff";

/**
 * Spec 038 US5 (FR-050 to FR-058): the open sessions from the API's own list, with a message when it
 * can't load; a workspace waiting for deletion, on a desktop and a phone; leaving a workspace asks
 * first; the gap of «Confirma que eres tú»; and the lines of «Datos de la casa». Fictional data.
 */
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 844 };

const bodyOf = (email: string) => `(SELECT id FROM "user" WHERE lower(email) = lower('${email}'))`;

const box = async (locator: Locator) => (await locator.boundingBox())!;

test("«Sesiones abiertas» two days after signing in, and when the list can't load", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("open-sessions");
  const phone = await browser.newContext({ locale: "es-CR" });
  await signIn(await phone.newPage(), email);
  await signIn(page, email);
  // Both sign-ins are two days old, and the identity step too.
  runSql(`UPDATE session SET created_at = now() - interval '2 days' WHERE user_id = ${bodyOf(email)}`);
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '1 day'
      WHERE user_id = ${bodyOf(email)}`,
  );
  await page.setViewportSize(DESKTOP);

  const list = "**/api/v1/me/sessions";
  await page.route(list, (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto("/es/settings/security");
  const sessions = page.getByRole("region", { name: "Sesiones abiertas" });
  await expect(sessions.getByRole("alert")).toHaveText("No pudimos cargar tus sesiones abiertas.");
  await expectNoViolations(page, "Seguridad, with the list that can't load");
  await page.unroute(list);
  await sessions.getByRole("button", { name: "Reintentar" }).click();
  const rows = sessions.locator(".setting-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Este dispositivo");
  await expect(sessions.getByRole("alert")).toHaveCount(0);

  // Closing one asks who it is: 8 px between the two ways, and nothing closes on «Cancelar».
  const close = rows.nth(1).getByRole("button", { name: /^Cerrar la sesión de / });
  await close.click();
  const dialog = page.getByRole("dialog", { name: "Confirma que eres tú" });
  await expect(dialog).toBeVisible();
  const methods = dialog.locator(".step-up-methods > .button");
  if ((await methods.count()) > 1) {
    const [first, second] = [await box(methods.first()), await box(methods.nth(1))];
    expect(second.y - (first.y + first.height)).toBeCloseTo(8, 0);
  }
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(rows).toHaveCount(2);

  runSql(`UPDATE session_assurance SET strong_auth_at = now() WHERE user_id = ${bodyOf(email)}`);
  await close.click();
  await expect(page.getByRole("status")).toContainText(/^Cerramos la sesión de /);
  await expect(rows).toHaveCount(1);
  expect((await phone.request.get("/api/v1/me")).status()).toBe(401);
  await phone.close();

  // A passkey needs a sign-in of the last day: said before asking who it is, with the way to do it.
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '1 day'
      WHERE user_id = ${bodyOf(email)}`,
  );
  await page.getByRole("button", { name: /^Agregar passkey/ }).click();
  const again = page.getByRole("button", { name: "Cerrar sesión y entrar de nuevo" });
  await expect(again).toBeVisible();
  await expect(page.getByRole("status").filter({ has: again })).toContainText(
    "solo puedes agregar una passkey durante las 24 horas después de entrar",
  );
  await expect(dialog).toHaveCount(0);
  await expectNoViolations(page, "Seguridad, with the passkey's message");
  await again.click();
  await expect(page).toHaveURL(/\/es\/sign-in$/);
});

test("a workspace waiting for deletion says so in Inicio and Ajustes", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("pending-deletion"));
  await publishGuide(page);
  const workspaceId = await workspaceIdOf(page);
  runSql(
    `UPDATE workspace SET status = 'pending_deletion', deleted_at = now(),
            purge_after = now() + interval '30 days' WHERE id = $1`,
    [workspaceId],
  );
  const restore = page.getByRole("button", { name: "Restaurar espacio de trabajo" });
  const title = page.getByRole("heading", { name: "Este espacio de trabajo se va a eliminar" });

  for (const [size, paths] of [
    [DESKTOP, ["home", "settings", "settings/assistant", "settings/contacts", "settings/plan"]],
    [PHONE, ["home", "settings/workspace", "settings/members"]],
  ] as const) {
    await page.setViewportSize(size);
    for (const path of paths) {
      const where = `${path} at ${size.width}`;
      await page.goto(`/es/${path}`);
      await expect(title, where).toHaveCount(1);
      await expect(restore, where).toHaveCount(1);
      await expect(page.getByText("Algo salió mal"), where).toHaveCount(0);
      await expect(page.getByText("No pudimos cargar"), where).toHaveCount(0);
      await expectFits(page, where);
    }
  }
  // On a phone «Ajustes» keeps its list, with the way to the notice.
  await page.goto("/es/settings");
  await expect(page.getByRole("link", { name: "Restaurarlo en Espacio de trabajo" })).toBeVisible();

  await page.setViewportSize(DESKTOP);
  await page.goto("/es/home");
  await expectNoViolations(page, "Inicio, waiting for deletion");
  await restore.click();
  await expect(page.getByRole("region", { name: "Tus casas" })).toBeVisible();
  await expect(title).toHaveCount(0);
});

test("leaving a workspace asks first", async ({ page, browser }) => {
  await signIn(page, uniqueEmail("leave-owner"));
  const workspaceId = await workspaceIdOf(page);
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const agent = await context.newPage();
  const email = uniqueEmail("leave-agent");
  await signIn(agent, email);
  addMember(workspaceId, email, "agent");
  await agent.goto("/es/settings/workspace");
  const leave = agent.getByRole("button", { name: "Salir", exact: true });

  await leave.click();
  const sure = agent.getByRole("dialog", { name: /^¿Salir de / });
  await expect(sure).toContainText("Pierdes el acceso a este espacio de trabajo.");
  await sure.getByRole("button", { name: "Cancelar" }).click();
  await expect(sure).toHaveCount(0);
  expect((await agent.request.get(`/api/v1/workspaces/${workspaceId}`)).status()).toBe(200);

  await leave.click();
  await sure.getByRole("button", { name: "Salir", exact: true }).click();
  await expect(agent).not.toHaveURL(/\/settings\//);
  expect((await agent.request.get(`/api/v1/workspaces/${workspaceId}`)).status()).toBe(404);
  await context.close();
});

/** Sets how the guest gets in, with the code saved. */
async function saveAccess(page: Page, house: string): Promise<void> {
  const { version } = (await (await page.request.get(house)).json()) as { version: string };
  const saved = await page.request.put(house, {
    data: {
      version,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      wifi: { network: "CasaColibri" },
      accessMethod: "keybox",
      lockboxCode: LOCKBOX,
      checkInNote: null,
      address: {
        country: "CR",
        districtCode: "10105",
        line1: "Calle Ficticia 123",
        unit: null,
        city: null,
        region: null,
        postalCode: null,
      },
      pin: { latitude: 9.8818, longitude: -85.5302 },
      healthCenter: null,
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

test("«Datos de la casa»: values on one line, a whole note, and both buttons together", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("house-lines"));
  const guide = await publishGuide(page);
  await saveAccess(page, `${guide.base}/house`);
  const data = page.getByRole("region", { name: "Datos de la casa" });
  const fact = (name: string) =>
    data.locator(".house-facts > div").filter({ has: page.getByText(name, { exact: true }) });
  const note = data.locator(".house-code-count");

  for (const width of [320, 375, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/es/properties/${guide.propertyId}`);
    await expect(note).toHaveText("(1 código guardado)");
    const lines = await note.evaluate(
      (el) => new Set([...el.getClientRects()].map((rect) => Math.round(rect.top))).size,
    );
    expect(lines, `${width}: the note`).toBe(1);
    await expectFits(page, `Resumen at ${width}`);
    if (width < 400) continue;
    // The first line of both values, not the boxes: «Ver» used to push its own down.
    const firstLine = (name: string) =>
      fact(name)
        .locator("dd")
        .evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          return range.getClientRects()[0]!.top;
        });
    expect(
      Math.abs((await firstLine("Wi-Fi")) - (await firstLine("Cómo entrar"))),
      `${width}: «Wi-Fi» and «Cómo entrar»`,
    ).toBeLessThan(1);
  }

  await data.getByRole("button", { name: "Editar horarios y capacidad" }).click();
  const [save, cancel] = [
    data.getByRole("button", { name: "Guardar cambios" }),
    data.getByRole("button", { name: "Cancelar" }),
  ];
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    // The page rearranges after a resize, and each box is its own read.
    await expect(async () => {
      const [one, other] = [await box(save), await box(cancel)];
      expect(Math.abs(one.y - other.y), `${width}: one line`).toBeLessThan(1);
      expect(other.x - (one.x + one.width), `${width}: the gap`).toBeCloseTo(8, 0);
      // «Código postal» is over its field, in line with the field beside it.
      const [unit, postal] = [
        await box(data.getByLabel("Casa, apartamento o local")),
        await box(data.getByLabel("Código postal")),
      ];
      const label = await box(data.locator("label", { hasText: "Código postal" }));
      expect(Math.abs(postal.y - unit.y), `${width}: the fields`).toBeLessThan(1);
      expect(Math.abs(postal.x - label.x), `${width}: the label`).toBeLessThan(1);
    }).toPass({ timeout: 10_000 });
  }
  await cancel.click();
  await expect(save).toHaveCount(0);
});
