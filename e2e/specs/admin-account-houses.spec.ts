import { expect, test } from "@playwright/test";
import { runSql } from "../helpers/db";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 046 parts A and B (drawings 1 and 2): the account panel lists the team and the houses, and a
 * house opens its read-only sheet. Spec 047 part A (drawing ver-la-guia.png): «Ver la guía» opens
 * the published guide in Admin, in the same tab, without loading the public guide. Fictional
 * accounts and example.com addresses only.
 */

test("staff see an account's team and houses, and read a house's published guide in Admin", async ({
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

  // Drawing 2: the house's sheet, counts only.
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
  await expect(panel.locator(".house-sheet-note")).toHaveText(
    "Se abre la guía publicada. No muestra códigos de acceso, la clave del Wi-Fi, chats ni datos de huéspedes.",
  );
  const open = panel.getByRole("link", { name: "Ver la guía", exact: true });
  await expect(open).not.toHaveAttribute("target");
  await expect(open).toHaveAttribute(
    "href",
    `/es/admin/accounts/${guide.workspaceId}/properties/${guide.propertyId}/guide`,
  );
  await expectNoViolations(page, "house sheet");

  // Spec 047 part A: the published guide, read-only, in the admin's language. Nothing loads the
  // public guide or the guest API, so nothing counts an open.
  const guestRequests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/g\//.test(pathname) || pathname.startsWith("/api/v1/guest/")) {
      guestRequests.push(pathname);
    }
  });
  await open.click();
  await expect(page).toHaveURL(/\/es\/admin\/accounts\/[^/]+\/properties\/[^/]+\/guide$/);
  await expect(page.getByRole("heading", { name: "Guía de Casa Brisa", level: 1 })).toBeVisible();
  await expect(page.locator(".staff-guide-head")).toContainText(/Publicada el \d+ \S+ \d{4} · /);
  const card = page.locator(".staff-guide-card");
  await expect(card.getByRole("heading", { level: 2 })).toHaveText(
    "Es la guía publicada, solo para ver",
  );
  await expect(card.locator("li")).toHaveText([
    "Los códigos, la clave del Wi-Fi y la nota de check-in salen ocultos.",
    "No muestra chats ni datos de huéspedes.",
    "Esta visita no cuenta en las estadísticas del anfitrión.",
  ]);
  const languages = page.getByRole("group", { name: "Idioma" });
  await expect(languages.getByRole("button", { name: "Español" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const guest = page.frameLocator("iframe.guest-frame");
  await expect(guest.getByRole("heading", { name: "Casa Brisa", level: 1 })).toBeVisible();
  await expect(guest.getByRole("navigation", { name: "Secciones de la guía" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar casa" })).toBeVisible();
  await expectNoViolations(page, "admin guide view");

  await languages.getByRole("button", { name: "Inglés" }).click();
  await expect(page).toHaveURL(/\/guide\?lang=en$/);
  await expect(languages.getByRole("button", { name: "Inglés" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(guest.getByRole("navigation", { name: "Guide sections" })).toBeVisible();

  // A phone: the same parts, the guest page last.
  await page.setViewportSize({ width: 390, height: 844 });
  const cardBox = (await card.boundingBox())!;
  const frameBox = (await page.locator("iframe.guest-frame").boundingBox())!;
  expect(frameBox.y).toBeGreaterThan(cardBox.y + cardBox.height);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(guestRequests, "requests to the public guide or the guest API").toEqual([]);

  // Back to the account, on the house's sheet.
  await page.getByRole("link", { name: "Volver a Casa Brisa" }).click();
  await expect(page).toHaveURL(/\/es\/admin\/accounts\?account=[^&]+&house=/);
  await expect(panel.getByRole("heading", { name: "Casa Brisa", level: 2 })).toBeFocused();
  await panel.getByRole("button", { name: /Volver a / }).click();
  await expect(panel.locator(".account-house").filter({ hasText: "Casa Brisa" })).toBeVisible();
});
