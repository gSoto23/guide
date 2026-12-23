import { expect, test, type Browser, type Page } from "@playwright/test";
import { addMember, stayLink } from "../helpers/benefits";
import {
  addStay,
  LOCKBOX,
  publishGuide,
  signIn,
  uniqueEmail,
  WIFI_PASSWORD,
} from "../helpers/guest";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 042 FR-006 to FR-008: Inicio, Propiedades, «Agregar propiedad» and the guide editor arrive
 * drawn with the host's data, read on the server. The page carries only what the browser receives
 * for that role, and no account or workspace ever sees another's page: not after signing out, not
 * when another account signs in on the same browser, and not after a workspace switch.
 */
const pagesOf = (propertyId: string) => [
  "/es/home",
  "/es/properties",
  "/es/properties/new",
  `/es/properties/${propertyId}/guide`,
];

/** A computer-sized window: the sidebar holds «Cerrar sesión» and the workspace switcher. */
async function desktop(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: PORTAL_URL,
    locale: "es-CR",
    viewport: { width: 1280, height: 800 },
  });
  return context.newPage();
}

/** Signs in an account that may already have a workspace, so it may land past onboarding. */
async function signInAgain(page: Page, email: string): Promise<void> {
  await page.goto("/es/sign-in");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/(onboarding|home|properties)/);
}

async function renameWorkspace(page: Page, name: string): Promise<void> {
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const renamed = await page.request.patch(`/api/v1/workspaces/${me.lastWorkspaceId}`, {
    data: { name },
  });
  expect(renamed.status()).toBe(200);
}

test("the pages arrive drawn, with nothing more than the browser gets for that role", async ({
  browser,
}) => {
  const name = `Casa Leída ${Date.now().toString().slice(-6)}`;
  const owner = await desktop(browser);
  await signIn(owner, uniqueEmail("read-owner"));
  const guide = await publishGuide(owner, { name });
  const stay = await addStay(owner, guide, 0);
  const token = new URL(await stayLink(owner, guide, stay.id)).pathname.split("/").pop()!;

  const invitadoEmail = uniqueEmail("read-invitado");
  const invitado = await desktop(browser);
  await signIn(invitado, invitadoEmail);
  addMember(guide.workspaceId, invitadoEmail, "agent");

  for (const [who, page] of [
    ["owner", owner],
    ["invitado", invitado],
  ] as const) {
    const html = new Map<string, string>();
    for (const path of pagesOf(guide.propertyId)) {
      // The raw first load (its HTML and the data inlined in it), and what an in-app navigation
      // receives: the server read runs for both.
      for (const [load, headers] of [
        ["first load", {}],
        ["navigation", { RSC: "1" }],
      ] as const) {
        const response = await page.request.get(path, { headers });
        expect(response.status(), `${who} ${path} ${load}`).toBe(200);
        const body = await response.text();
        expect(body, `${who} ${path} ${load}: the lockbox code`).not.toContain(LOCKBOX);
        expect(body, `${who} ${path} ${load}: the Wi-Fi password`).not.toContain(WIFI_PASSWORD);
        expect(body, `${who} ${path} ${load}: the stay link`).not.toContain(token);
        if (load === "first load") html.set(path, body);
        else if (path === "/es/home" || path === "/es/properties") {
          expect(body, `${who} ${path}: drawn on navigation`).toContain(name);
        }
      }
    }
    // Drawn on the server: the house and the guide are in the page as it arrives.
    expect(html.get("/es/home"), `${who}: Inicio`).toContain(name);
    expect(html.get("/es/properties"), `${who}: Propiedades`).toContain(name);
    expect(html.get(`/es/properties/${guide.propertyId}/guide`), `${who}: the editor`).toContain(
      "draftState",
    );
    // Money stays with those who manage earnings (spec 031 FR-024), as in the browser's own read.
    if (who === "owner") expect(html.get("/es/home")).toContain("generatedThisMonthCrc");
    else expect(html.get("/es/home")).not.toContain("generatedThisMonthCrc");
  }
});

test("signing out, another account or a workspace switch never shows the other's houses", async ({
  browser,
}) => {
  const suffix = Date.now().toString().slice(-6);
  const houseA = `Casa Ana ${suffix}`;
  const houseB = `Casa Beto ${suffix}`;
  const workspaceB = `Espacio Beto ${suffix}`;
  const emailB = uniqueEmail("read-beto");

  // Beto has his own house, set up in another browser.
  const elsewhere = await desktop(browser);
  await signIn(elsewhere, emailB);
  await renameWorkspace(elsewhere, workspaceB);
  await publishGuide(elsewhere, { name: houseB });
  await elsewhere.context().close();

  // Ana signs in here and opens two pages.
  const page = await desktop(browser);
  const documents: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "document") {
      void response.text().then(
        (body) => documents.push(body),
        () => undefined,
      );
    }
  });
  await signIn(page, uniqueEmail("read-ana"));
  const guideA = await publishGuide(page, { name: houseA });
  await page.goto("/es/properties");
  await expect(page.getByText(houseA)).toBeVisible();
  await page.goto("/es/home");
  await expect(page.getByText(houseA).first()).toBeVisible();

  // She signs out; Back reaches no page of hers.
  await page.locator(".side-nav").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/es\/sign-in/);
  documents.length = 0;
  await page.goBack();
  await expect(page).toHaveURL(/\/es\/sign-in/);
  await expect(page.getByText(houseA)).toHaveCount(0);
  expect(documents.join("\n")).not.toContain(houseA);

  // Beto signs in on the same browser: Propiedades and every page back show his house only.
  await signInAgain(page, emailB);
  await page.goto("/es/properties");
  await expect(page.getByText(houseB)).toBeVisible();
  for (let step = 0; step < 4; step += 1) {
    if (!(await page.goBack())) break;
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(houseA)).toHaveCount(0);
  }
  expect(documents.join("\n")).not.toContain(houseA);

  // Beto joins Ana's workspace, opens Inicio and Propiedades there, then switches to his own.
  addMember(guideA.workspaceId, emailB, "admin");
  await page.goto("/es/home");
  await expect(page.getByText(houseA).first()).toBeVisible();
  await page.locator(".side-nav").getByRole("link", { name: "Propiedades" }).click();
  await expect(page).toHaveURL(/\/es\/properties$/);
  await expect(page.getByText(houseA)).toBeVisible();
  await page.getByRole("button", { name: /Cambiar de espacio de trabajo/ }).click();
  await page.getByRole("button", { name: new RegExp(workspaceB) }).click();
  await expect(page.getByTestId("current-workspace")).toHaveText(workspaceB);
  await expect(page.getByText(houseB)).toBeVisible();
  await expect(page.getByText(houseA)).toHaveCount(0);

  // Back to Inicio, kept by the router from Ana's workspace: it shows Beto's.
  await page.goBack();
  await expect(page).toHaveURL(/\/es\/home$/);
  await expect(page.getByText(houseB).first()).toBeVisible();
  await expect(page.getByText(houseA)).toHaveCount(0);
});

test("an «Invitado» who signs in after the owner, in the same workspace, never sees the owner's view", async ({
  browser,
}) => {
  const house = `Casa Compartida ${Date.now().toString().slice(-6)}`;
  const emailInvitado = uniqueEmail("read-carla");
  const money = (page: Page) => page.getByRole("link", { name: /^Este mes/ });

  // Carla's account exists; she is an «Invitado» in Ana's workspace, which is her current one.
  const elsewhere = await desktop(browser);
  await signIn(elsewhere, emailInvitado);
  await elsewhere.context().close();

  const page = await desktop(browser);
  const documents: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "document") {
      void response.text().then(
        (body) => documents.push(body),
        () => undefined,
      );
    }
  });
  await signIn(page, uniqueEmail("read-ana-owner"));
  const guide = await publishGuide(page, { name: house });
  addMember(guide.workspaceId, emailInvitado, "agent");

  // Ana sees the money on Inicio, and moves to Propiedades inside the app (a server read too).
  await page.goto("/es/home");
  await expect(money(page)).toBeVisible();
  await page.locator(".side-nav").getByRole("link", { name: "Propiedades" }).click();
  await expect(page).toHaveURL(/\/es\/properties$/);
  await expect(page.getByText(house)).toBeVisible();
  await page.locator(".side-nav").getByRole("link", { name: "Inicio" }).click();
  await expect(money(page)).toBeVisible();
  await page.locator(".side-nav").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/es\/sign-in/);
  documents.length = 0;

  // Carla signs in on the same browser: the same house, without the money, here and on every
  // page back.
  await signInAgain(page, emailInvitado);
  await page.goto("/es/home");
  await expect(page.getByText(house).first()).toBeVisible();
  await expect(money(page)).toHaveCount(0);
  await page.locator(".side-nav").getByRole("link", { name: "Propiedades" }).click();
  await expect(page).toHaveURL(/\/es\/properties$/);
  await expect(page.getByText(house)).toBeVisible();
  for (let step = 0; step < 6; step += 1) {
    if (!(await page.goBack())) break;
    await page.waitForLoadState("networkidle");
    await expect(money(page)).toHaveCount(0);
  }
  expect(documents.join("\n")).not.toContain("generatedThisMonthCrc");
});
