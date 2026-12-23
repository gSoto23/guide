import { expect, test, type Browser, type Page } from "@playwright/test";
import { runSql, workspaceIdOf } from "../helpers/db";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { countSubject, latestCodeFor, latestMessageTo } from "../helpers/mailpit";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 041 FR-029 (founder, 2026-12-23): after sign-in, someone whose current workspace already
 * has a house goes straight to Inicio, never to «Cuéntanos de tus propiedades», and no onboarding
 * answer is saved for them: the owner who never answered, and an Administrador invited to it. A new
 * account with an empty workspace still gets the questions, and so does one whose only house was
 * removed. Fictional accounts only.
 */
const CODE = "Tu código de Guidesk";
const QUESTIONS = "Cuéntanos de tus propiedades";

/** Signs in on a new device with an emailed code, from the sign-in page or an invitation. */
async function signInOnNewDevice(
  browser: Browser,
  email: string,
  from = "/es/sign-in",
): Promise<Page> {
  const context = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const page = await context.newPage();
  await page.goto(from);
  if (from !== "/es/sign-in") await page.getByRole("button", { name: "Continuar" }).click();
  const sent = await countSubject(email, CODE);
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  // The code of this sign-in, not the one before it.
  await expect.poll(() => countSubject(email, CODE), { timeout: 20_000 }).toBeGreaterThan(sent);
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  return page;
}

async function expectInicio(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/es\/home$/);
  await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
  const answer = await (await page.request.get("/api/v1/me/onboarding")).json();
  expect(answer, "no onboarding answer saved for them").toMatchObject({
    answeredAt: null,
    skipped: false,
  });
}

test("an owner with a house goes to Inicio; with none, or only a removed one, gets the questions", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("start-owner");
  // A new account, its workspace empty: the questions, as before.
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: QUESTIONS, level: 1 })).toBeVisible();
  const guide = await publishGuide(page);

  // The next sign-in, never having answered: straight to Inicio.
  const again = await signInOnNewDevice(browser, email);
  await expectInicio(again);

  // Its only house removed, the workspace is empty again: the questions.
  runSql(
    `UPDATE property SET status = 'removed', removed_at = now(),
       purge_after = now() + interval '30 days' WHERE id = $1`,
    [guide.propertyId],
  );
  await again.goto("/es/start");
  await expect(again).toHaveURL(/\/es\/onboarding$/);
  await expect(again.getByRole("heading", { name: QUESTIONS, level: 1 })).toBeVisible();
});

test("an Administrador invited to a workspace with houses lands on Inicio", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("start-team-owner"));
  await publishGuide(page);
  const workspaceId = await workspaceIdOf(page);
  const email = uniqueEmail("start-admin");
  const invited = await page.request.post(`/api/v1/workspaces/${workspaceId}/invitations`, {
    data: { email, role: "admin" },
  });
  expect(invited.status()).toBe(201);
  const invitePath = (await latestMessageTo(email)).text.match(
    /\/es\/invite\/[A-Za-z0-9_-]{43}/,
  )?.[0];
  expect(invitePath, "invitation link in the email").toBeTruthy();

  // The first sign-in, from the invitation, goes back to it.
  const first = await signInOnNewDevice(browser, email, invitePath);
  await expect(first).toHaveURL(new RegExp(invitePath ?? ""));
  await first.getByRole("button", { name: "Aceptar invitación" }).click();
  await expect(first.getByText(/Ya formas parte de/)).toBeVisible();
  const me = (await (await first.request.get("/api/v1/me")).json()) as {
    memberships: { workspaceId: string; role: string }[];
  };
  expect(me.memberships).toEqual([expect.objectContaining({ workspaceId, role: "admin" })]);

  // The logo, and the next sign-in: Inicio, never the questions.
  await first.goto("/es/start");
  await expectInicio(first);
  await expectInicio(await signInOnNewDevice(browser, email));
});
