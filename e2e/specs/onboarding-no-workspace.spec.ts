import { expect, test, type Page } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { removeWorkspaces } from "../helpers/db";
import { signIn, uniqueEmail } from "../helpers/guest";
import { businessIdOf, createAccess, PROVIDER_PLACE, signInAsAccess } from "../helpers/provider";
import { expectNoViolations, signInAsStaff } from "../helpers/staff";

/**
 * Spec 041: onboarding in its own frame (US1), and accounts with no workspace (US2): staff, a
 * business access and a host who left their last workspace each land somewhere that works, never on
 * an endless skeleton, and a failed /me says so. axe, and no sideways scroll at 390, 768 and
 * 1280 px. Fictional accounts only.
 */
const WIDTHS = [390, 768, 1280] as const;
const EMPTY = "Todavía no tienes propiedades aquí";

async function expectEveryWidth(page: Page, screen: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways, `${screen} at ${width} px: sideways scroll`).toBeLessThanOrEqual(0);
    await expectNoViolations(page, `${screen} at ${width} px`);
  }
}

async function expectEmptyState(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: EMPTY })).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
}

test("a new host answers onboarding in its own frame, by keyboard too", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("onboarding"));
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(
    page.getByRole("heading", { level: 1, name: "Cuéntanos de tus propiedades" }),
  ).toBeVisible();
  // Its own frame: no portal menu or workspace switcher; the logo and «Cerrar sesión» on top, and
  // «Lo que sigue» beside the form.
  await expect(page.locator(".app-shell")).toHaveCount(0);
  await expect(page.getByTestId("current-workspace")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Lo que sigue" })).toBeVisible();
  await expect(page.getByText("Nombre, dirección, ubicación y horarios.")).toBeVisible();

  // The drawing's 32 px title; the questions start where the title does, and «Cerrar sesión» ends
  // at the column's edge (coordinator's review, 2026-12-22).
  const title = page.getByRole("heading", { level: 1 });
  expect(await title.evaluate((node) => getComputedStyle(node).fontSize)).toBe("32px");
  const lefts = await page.evaluate(() => {
    const textLeft = (node: Element) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().left;
    };
    return [
      ...[...document.querySelectorAll(".onboarding-form legend")].map(textLeft),
      textLeft(document.querySelector(".onboarding-shell h1")!),
    ];
  });
  for (const left of lefts) expect(Math.abs(left - lefts.at(-1)!)).toBeLessThan(1);
  const ends = await page.evaluate(() => {
    const words = document.createRange();
    words.selectNodeContents(document.querySelector(".onboarding-sign-out")!);
    const column = document.querySelector(".onboarding-form")!.getBoundingClientRect();
    return { words: words.getBoundingClientRect().right, column: column.right };
  });
  expect(Math.abs(ends.words - ends.column), JSON.stringify(ends)).toBeLessThan(1.5);
  // «Elige un país» is gray until a country is chosen.
  const country = page.getByLabel("¿En qué país están?");
  const ink = () => country.evaluate((node) => getComputedStyle(node).color);
  expect(await ink()).toBe("rgb(108, 108, 112)");

  // Three cards in one row; real radios that the arrow keys move between.
  const cards = page.locator(".option-tiles-3 .option-tile");
  await expect(cards).toHaveCount(3);
  const tops = await cards.evaluateAll((all) =>
    all.map((card) => Math.round(card.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
  await page.getByRole("radio", { name: "1 o 2" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "De 3 a 10" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "1 o 2" })).not.toBeChecked();

  // «Sí» opens the programs, without «No uso ninguno»; «Otro» asks its name; «No» clears both.
  const program = page.getByLabel("¿Qué programa usas?");
  await expect(program).toHaveCount(0);
  await page.getByRole("radio", { name: "Sí", exact: true }).check();
  await expect(program).toBeVisible();
  await expect(program.locator("option", { hasText: "No uso ninguno" })).toHaveCount(0);
  await program.selectOption("other");
  await expect(page.getByLabel("Nombre del programa")).toBeVisible();
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await expect(program).toHaveCount(0);
  await expect(page.getByLabel("Nombre del programa")).toHaveCount(0);
  await page.getByRole("radio", { name: "Sí", exact: true }).check();
  await expect(program).toHaveValue("");
  await country.selectOption("CR");
  expect(await ink()).not.toBe("rgb(108, 108, 112)");
  await expectEveryWidth(page, "onboarding");

  // «Omitir por ahora» sits centered under «Continuar» at every width (drawings 1 and 2).
  const next = page.getByRole("button", { name: "Continuar" });
  const skip = page.getByRole("button", { name: "Omitir por ahora" });
  const center = async (target: typeof next) => {
    const box = await target.boundingBox();
    return (box?.x ?? 0) + (box?.width ?? 0) / 2;
  };
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(Math.abs((await center(skip)) - (await center(next)))).toBeLessThan(2);
  }

  // Phones leave «Lo que sigue» out.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Lo que sigue" })).toBeHidden();
  expect((await next.boundingBox())?.width ?? 0).toBeGreaterThan(300);

  // «Sí» with no program chosen is not an error: it is saved as no answer.
  await next.click();
  await expect(page).toHaveURL(/\/es\/properties\/new\?path=individual/);
  const saved = await (await page.request.get("/api/v1/me/onboarding")).json();
  expect(saved).toMatchObject({ propertiesBucket: "3_10", pms: null, country: "CR" });
});

test("staff with no workspace go to Administración, and host pages show the empty state", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const email = await signInAsStaff(page, "sin-espacio-staff");
  removeWorkspaces(email);
  await page.goto("/es/start");
  await expect(page).toHaveURL(/\/es\/admin$/);
  // Onboarding's next step needs a workspace, so it sends them on the same way.
  await page.goto("/es/onboarding");
  await expect(page).toHaveURL(/\/es\/admin$/);

  for (const route of ["/es/properties/new", "/es/home"]) {
    await page.goto(route);
    await expectEmptyState(page);
  }
  await expect(page.getByText("Entraste como administrador de Guidesk.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir a Administración" })).toHaveClass(
    /button-primary/,
  );
  await expect(page.getByRole("button", { name: "Crear espacio" })).toHaveClass(/button-secondary/);
  await expect(page.getByRole("link", { name: "Ir al panel de comercio" })).toHaveCount(0);

  // The menu keeps only the person's own pages, with no workspace switcher.
  await page.setViewportSize({ width: 1280, height: 900 });
  const menu = page.locator(".side-nav");
  await expect(menu.getByRole("link")).toHaveText(["Mi cuenta", "Seguridad"]);
  await expect(page.getByTestId("current-workspace")).toHaveCount(0);
  await expectEveryWidth(page, "empty state for staff");

  // «Mi cuenta» and «Seguridad» still open.
  await page.setViewportSize({ width: 1280, height: 900 });
  await menu.getByRole("link", { name: "Seguridad" }).click();
  await expect(page).toHaveURL(/\/es\/settings\/security$/);
  await expect(page.getByRole("heading", { level: 1, name: "Seguridad" })).toBeVisible();
  await expect(page.getByText(EMPTY)).toHaveCount(0);
  await menu.getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta" })).toBeVisible();

  // A new workspace takes the normal first-time path: they never answered onboarding.
  await page.goto("/es/home");
  await page.getByRole("button", { name: "Crear espacio" }).click();
  await page.getByLabel("Nombre del nuevo espacio de trabajo").fill("Casas del equipo");
  await page.getByRole("button", { name: "Crear", exact: true }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);
});

test("a business access with no workspace goes to its panel, which host pages offer too", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const name = `Soda Sin Espacio ${Date.now() % 1_000_000}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const email = uniqueEmail("comercio-sin-espacio");
  createAccess(businessIdOf(name), email, "owner");
  await page.goto("/es/provider");
  await signInAsAccess(page, email);
  await expect(page).toHaveURL(/\/es\/provider/);

  await page.goto("/es/start");
  await expect(page).toHaveURL(/\/es\/provider/);
  await page.goto("/es/home");
  await expectEmptyState(page);
  await expect(page.getByRole("button", { name: "Crear espacio" })).toHaveClass(/button-primary/);
  await expect(page.getByRole("link", { name: "Ir al panel de comercio" })).toHaveAttribute(
    "href",
    "/es/provider",
  );
  await expect(page.getByRole("link", { name: "Ir a Administración" })).toHaveCount(0);
  await expect(page.getByText("administrador")).toHaveCount(0);
  await expectEveryWidth(page, "empty state for a business access");
});

test("someone who left their last workspace gets «Crear espacio» and a short menu", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("sin-espacio-anfitrion");
  await signIn(page, email);
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  await expect(page).toHaveURL(/\/es\/properties\/new/);
  removeWorkspaces(email);

  await page.goto("/es/start");
  await expect(page).toHaveURL(/\/es\/home$/);
  await expectEmptyState(page);
  await expect(page.getByText("Para manejar propiedades, crea un espacio de trabajo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear espacio" })).toHaveClass(/button-primary/);
  await expect(page.getByRole("link", { name: "Ir a Administración" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ir al panel de comercio" })).toHaveCount(0);
  await page.goto("/es/onboarding");
  await expect(page).toHaveURL(/\/es\/home$/);
  await expectEmptyState(page);

  // On a phone the bar keeps «Mi cuenta» and «Seguridad», and the page offers «Cerrar sesión»;
  // from 1024 px only the sidebar's foot does.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".bottom-bar").getByRole("link")).toHaveText(["Mi cuenta", "Seguridad"]);
  const pageSignOut = page.locator(".no-workspace").getByRole("button", { name: "Cerrar sesión" });
  await expect(pageSignOut).toBeVisible();
  await expectEveryWidth(page, "empty state for a host");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(pageSignOut).toBeHidden();
  const footSignOut = page.locator(".side-foot").getByRole("button", { name: "Cerrar sesión" });
  await expect(footSignOut).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });

  // «Cancelar» beside «Crear» goes back to the buttons, with the focus on «Crear espacio».
  await page.getByRole("button", { name: "Crear espacio" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByLabel("Nombre del nuevo espacio de trabajo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Crear espacio" })).toBeFocused();

  // They already skipped onboarding, so a new workspace opens Inicio with the whole menu.
  await page.getByRole("button", { name: "Crear espacio" }).click();
  await page.getByLabel("Nombre del nuevo espacio de trabajo").fill("Mis casas");
  await page.getByRole("button", { name: "Crear", exact: true }).click();
  await expect(page).toHaveURL(/\/es\/home$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  await expect(page.getByTestId("current-workspace")).toHaveText("Mis casas");
  await expect(page.getByText(EMPTY)).toHaveCount(0);
});

test("a failed account load says so with a retry, instead of looking like no workspace", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("cuenta-falla"));
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  await expect(page).toHaveURL(/\/es\/properties\/new/);
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/problem+json",
      body: JSON.stringify({ type: "about:blank", title: "Error", status: 500, code: "internal_error" }),
    }),
  );
  // The server's read of the account (spec 042 FR-006) gives nothing either, as when the API is
  // late: the page loads without the session, so the browser's own read decides.
  const session = (await page.context().cookies()).filter((cookie) =>
    cookie.name.endsWith("session_token"),
  );
  await page.context().clearCookies({ name: /session_token$/ });
  await page.goto("/es/home");
  await expect(page.getByText("No pudimos cargar tu cuenta.")).toBeVisible();
  await expect(page.getByText(EMPTY)).toHaveCount(0);
  await page.context().addCookies(session);
  await page.unroute("**/api/v1/me");
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  await expect(page.getByText("No pudimos cargar tu cuenta.")).toHaveCount(0);
});
