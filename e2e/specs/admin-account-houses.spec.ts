import { expect, test, type Page } from "@playwright/test";
import { runSql } from "../helpers/db";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 046 parts A and B (drawings 1 and 2): the account panel lists the team and the houses; a
 * house opens its read-only sheet, and «Ver la guía» opens the public guide without counting an
 * open. Fictional accounts and example.com addresses only.
 */

/** Opens `url` in a fresh tab of `page`'s context and says whether the guide posted an open. */
async function postsAnOpen(page: Page, url: string): Promise<boolean> {
  const tab = await page.context().newPage();
  let posted = false;
  tab.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/v1/guest/opens")) posted = true;
  });
  await tab.goto(url);
  await expect(tab.locator("main")).toBeVisible();
  await tab.waitForLoadState("networkidle");
  await tab.close();
  return posted;
}

test("staff see an account's team and houses, and open a house's guide without counting it", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const hostEmail = uniqueEmail("account-houses-host");
  const invited = uniqueEmail("account-houses-invited");
  const host = await browser.newContext({ locale: "es-CR" });
  const hostPage = await host.newPage();
  await signIn(hostPage, hostEmail);
  const guide = await publishGuide(hostPage, { name: "Casa Brisa" });
  // The share screen makes the house link, as the host's first share does.
  expect((await hostPage.request.get(`${guide.base}/share`)).ok()).toBe(true);
  runSql(
    `INSERT INTO invitation (workspace_id, email, role, token_hash, expires_at)
     VALUES ($1, $2, 'agent', md5(random()::text), now() + interval '7 days')`,
    [guide.workspaceId, invited],
  );
  await host.close();

  await signInAsStaff(page, "account-houses");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/accounts");
  await page.getByLabel("Buscar cuenta o correo").fill(hostEmail);
  const row = page.locator(".ledger-table tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(hostEmail);
  await row.getByRole("button").first().click();
  const panel = page.locator(".account-panel");

  // Drawing 1: «Casas» with the zone and the guide's state; «Equipo» by role, then invitations.
  await expect(panel.getByRole("heading", { name: "Casas", level: 3 })).toBeVisible();
  const house = panel.locator(".account-house").filter({ hasText: "Casa Brisa" });
  await expect(house).toContainText("Sámara · Guía publicada");
  await expect(house.getByLabel("Plan de Casa Brisa")).toHaveValue("free");
  const team = panel.locator(".account-team");
  await expect(team.getByRole("heading", { name: "Equipo", level: 3 })).toBeVisible();
  await expect(team.locator("li")).toHaveText([
    new RegExp(`${hostEmail}\\s*Dueño`),
    new RegExp(`${invited}\\s*Invitación pendiente`),
  ]);
  await expectNoViolations(page, "account panel with houses and team");

  // Drawing 2: the house's sheet, counts only, and the public guide in a new tab.
  await house.getByRole("button", { name: "Casa Brisa" }).click();
  await expect(panel.getByRole("heading", { name: "Casa Brisa", level: 2 })).toBeFocused();
  const rows = panel.locator(".house-sheet-row");
  await expect(rows).toHaveText([
    /Lugar\s*Sámara, Costa Rica/,
    /Plan\s*Free/,
    /Idiomas de la guía\s*Español e inglés/,
    /Última publicación\s*\d/,
    /Falta por completar\s*Nada/,
    /Calendarios conectados\s*—/,
    /Reservas próximas\s*0/,
  ]);
  await expect(panel).toContainText("No muestra códigos de acceso, la clave del Wi-Fi");
  const open = panel.getByRole("link", { name: /Ver la guía/ });
  await expect(open).toHaveAttribute("target", "_blank");
  const href = (await open.getAttribute("href"))!;
  expect(href).toMatch(/\/g\/[a-z2-7]{26}#sin-conteo$/);
  await expectNoViolations(page, "house sheet");

  // FR-B04: staff's visit is not a guest's open; the same link without the fragment counts.
  expect(await postsAnOpen(page, href), "an open from «Ver la guía»").toBe(false);
  const guest = await browser.newContext({ locale: "es-CR" });
  expect(await postsAnOpen(await guest.newPage(), href.replace("#sin-conteo", ""))).toBe(true);
  await guest.close();

  await panel.getByRole("button", { name: /Volver a / }).click();
  await expect(panel.locator(".account-house").filter({ hasText: "Casa Brisa" })).toBeVisible();
});
