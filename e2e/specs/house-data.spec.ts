import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { fillCostaRicaAddress } from "../helpers/address";
import { signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor, latestMessageTo, waitForSubject } from "../helpers/mailpit";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 026 US2 (T041, quickstart 1–4): the owner fills «Datos de la casa» with Portón y caja,
 * both codes, a note that holds a code (warning), Wi-Fi, a Costa Rica address and a pin pasted as
 * coordinates; the overview shows the access with covered codes and the printed address; an
 * «Invitado» sees the page read-only. No Maps key here: the picker shows only its shortcuts. All
 * data is fictional.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const GATE = "418273";
const LOCKBOX = "5521";

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

async function inviteAgent(browser: Browser, owner: Page): Promise<Page> {
  const email = uniqueEmail("house-agent");
  await owner.goto("/es/settings/members");
  await owner.getByRole("button", { name: "Invitar", exact: true }).click();
  await owner.getByLabel("Correo", { exact: true }).fill(email);
  await owner.getByRole("radio", { name: /Invitado/ }).check();
  await owner.getByRole("button", { name: "Enviar invitación" }).click();
  const { text } = await latestMessageTo(email);
  const invitePath = text.match(/\/es\/invite\/[A-Za-z0-9_-]{43}/)?.[0] ?? "";
  const context = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const agent = await context.newPage();
  await agent.goto(invitePath);
  await agent.getByRole("button", { name: "Continuar" }).click();
  await agent.getByLabel("Tu correo").fill(email);
  await agent.getByRole("button", { name: "Enviarme un código" }).click();
  await waitForSubject(email, "Tu código de Guidesk");
  await agent.getByLabel("Código").fill(await latestCodeFor(email));
  await agent.getByRole("button", { name: "Entrar" }).click();
  await agent.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(agent.getByText(/Ya formas parte de/)).toBeVisible();
  return agent;
}

test("house data: access and codes, note warning, address, pin, overview, Invitado", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("house"));
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const created = await page.request.post(`/api/v1/workspaces/${me.lastWorkspaceId}/properties`, {
    data: {
      name: "Casa Datos",
      addressLine1: "Calle Ficticia 123",
      city: "San José",
      country: "CR",
      pin: { latitude: 9.92, longitude: -84.05 },
      timeZone: "America/Costa_Rica",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 4,
      guideLanguages: ["es", "en"],
    },
  });
  const { id } = (await created.json()) as { id: string };

  await page.goto(`/es/properties/${id}`);
  await page.getByRole("link", { name: "Editar acceso y ubicación" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/properties/${id}/details$`));
  await expect(page.getByRole("heading", { name: "Datos de la casa", level: 1 })).toBeVisible();
  // No key on this stage: no map, the shortcuts still work (FR-021).
  await expect(page.getByRole("button", { name: "Abrir mapa" })).toHaveCount(0);

  await page.getByLabel("Nombre de la red").fill("CasaDatos");
  await page.getByLabel(/^Contraseña/).fill("PalmeraAzul77");
  await page.getByRole("radio", { name: "Portón y caja" }).check();
  await page.getByLabel("Código del portón").fill(GATE);
  await page.getByLabel("Código de la caja").fill(LOCKBOX);
  await page.getByRole("textbox", { name: "Nota de check-in" }).fill(`El portón abre con ${GATE}.`);
  await expect(page.getByText("Quedan 174 de 200 caracteres")).toBeVisible();
  await fillCostaRicaAddress(page, "200 m norte de la iglesia", "Zapote");
  await expect(page.getByLabel("Código postal")).toHaveValue("10105");
  await expect(
    page.getByText("200 m norte de la iglesia; Zapote, San José, San José, 10105"),
  ).toBeVisible();
  await page.getByLabel("Enlace de Google Maps o Waze, o coordenadas").first().fill("9.9355, -84.0567");
  await page.getByRole("button", { name: "Pegar enlace" }).first().click();
  await expect(page.getByText("Pin en 9.935500, -84.056700")).toBeVisible();
  await expectNoViolations(page, "house data form");

  // Spec 036a FR-020: at the top of the long form «Guardar» is already in view, above the tab bar.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const save = page.getByRole("button", { name: "Guardar" });
  await expect(save).toBeInViewport();
  const tabBar = await page.locator(".bottom-bar").boundingBox();
  const saveBox = await save.boundingBox();
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(tabBar!.y);
  await save.click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expect(page.getByText(/La nota tiene un código guardado de esta casa/)).toBeVisible();
  await expect(page.getByText("guardado", { exact: false }).first()).toBeVisible();
  expect(await page.content()).not.toContain(GATE + "<");
  await expect(page.getByLabel("Código del portón")).toHaveCount(0);

  // Spec 035 FR-016: the «Resumen» tab, not a back link to a sibling tab.
  await page.locator(".property-tabs").getByRole("link", { name: "Resumen" }).click();
  const summary = page.getByRole("region", { name: "Datos de la casa" });
  await expect(summary).toContainText("Portón y caja");
  await expect(summary).toContainText("2 códigos guardados");
  await expect(summary).toContainText("Zapote, San José, San José, 10105");
  await expect(summary).toContainText("con pin en el mapa");
  await expect(summary.getByRole("button", { name: "Ver Código del portón" })).toBeVisible();
  await summary.getByRole("button", { name: "Ver Código del portón" }).click();
  await expect(summary.locator("code")).toHaveText(GATE);

  // FR-021: from 1024 px each part's title is beside its fields, and the bar still saves.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/es/properties/${id}/details`);
  const wifi = page.getByRole("region", { name: "Wi-Fi" });
  const head = await wifi.locator(".form-section-head").boundingBox();
  const fields = await wifi.locator(".form-section-fields").boundingBox();
  expect(fields!.x).toBeGreaterThan(head!.x + head!.width);
  await expect(page.getByRole("button", { name: "Guardar" })).toBeInViewport();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expectNoViolations(page, "house data form at 1440 px");

  const agent = await inviteAgent(browser, page);
  await agent.goto(`/es/properties/${id}/details`);
  await expect(agent.getByText(/solo el dueño o un administrador los cambia/)).toBeVisible();
  await expect(agent.getByRole("button", { name: "Guardar" })).toHaveCount(0);
  await expect(agent.getByLabel("Nombre de la red")).toBeDisabled();
  await agent.goto(`/es/properties/${id}`);
  await expect(agent.getByRole("region", { name: "Datos de la casa" })).toContainText("Portón y caja");
  await expect(agent.getByRole("button", { name: /^Ver Código/ })).toHaveCount(0);
});
