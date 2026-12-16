import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Feature 014: the public home, privacy policy, and terms (US1, US2), the consent line, robots and
 * sitemap, and accessibility. Synthetic visitor only; no account needed.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

/** Every request the page makes, to check that none leaves the portal's origin (AC-SEC-006). */
function recordRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  return urls;
}

test("the home page explains Guidesk, shows the plans, and starts free (US1)", async ({
  page,
  baseURL,
}) => {
  const requests = recordRequests(page);
  await page.goto("/es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // Feature 023: the apple.com-style home, with real guide screenshots and a plans grid.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu casa responde sola.");
  await expect(page.locator(".home-hero img")).toBeVisible();
  await expect(page.locator(".home-steps > li")).toHaveCount(3);
  for (const id of ["guide", "assistant", "extras", "plans"]) {
    await expect(page.locator(`#${id} h2`)).toBeVisible();
  }

  // Spec 036b FR-025: the compare table is for 768 px and wider (phones get cards, below).
  await page.setViewportSize({ width: 1280, height: 900 });
  const plans = page.locator("#plans");
  // Spec 034a FR-014: a plan per property, with its price and replies; no seats row.
  await expect(plans.getByText("Gratis hasta 2 propiedades, sin tarjeta.", { exact: false })).toBeVisible();
  const grid = plans.getByRole("table", { name: "Comparación de planes" });
  await expect(grid.getByRole("columnheader")).toHaveCount(3);
  for (const price of ["USD 0", "USD 5", "USD 10"]) {
    await expect(grid.getByText(price, { exact: true })).toBeVisible();
  }
  await expect(grid.getByText("al mes por propiedad")).toHaveCount(3);
  await expect(grid.getByRole("row").nth(1)).toContainText("Hasta 2");
  await expect(grid.getByText("50 al mes")).toBeVisible();
  await expect(grid.getByText("100 al mes")).toBeVisible();
  await expect(grid.getByText("200 al mes")).toBeVisible();
  // Spec 025: no platform fee on extras.
  await expect(grid.getByRole("row")).toHaveCount(3);
  await expect(grid.getByText(/comisión/)).toHaveCount(0);

  const footer = page.locator(".public-footer");
  await expect(footer.getByRole("link", { name: "Privacidad" })).toHaveAttribute(
    "href",
    "/es/privacy",
  );
  await expect(footer.getByRole("link", { name: "Términos" })).toHaveAttribute("href", "/es/terms");
  // Spec 036b FR-024: businesses find their sign-in from the footer.
  await expect(footer.getByRole("link", { name: "Para comercios" })).toHaveAttribute(
    "href",
    "/es/provider/sign-in",
  );
  await expect(footer.getByText(/© \d{4} /)).toBeVisible();

  const origin = new URL(baseURL ?? PORTAL_URL).origin;
  expect(requests.filter((url) => !url.startsWith(origin) && !url.startsWith("data:"))).toEqual([]);

  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your home answers for you.");
  await expect(page.locator("#plans table").getByText("a month per property")).toHaveCount(3);

  await page.getByRole("link", { name: "Start free" }).first().click();
  await expect(page).toHaveURL(/\/en\/sign-in$/);
});

test("on a phone the plans are cards and the hero starts high (spec 036b FR-025)", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/es");
  const headline = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(headline!.y).toBeLessThan(844 / 4);
  const mockup = await page.locator(".home-hero img").first().boundingBox();
  expect(mockup!.y).toBeLessThan(844);
  // P-02: the strip of the mockup in the first screen is not the largest paint; a text is.
  const largest = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries() as (PerformanceEntry & { element?: Element | null })[];
          resolve(entries.at(-1)?.element?.tagName ?? "none");
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(["H1", "P"], "the landing's largest paint").toContain(largest);

  const plans = page.locator("#plans");
  await expect(plans.getByRole("table")).toBeHidden();
  const cards = plans.locator(".plan-card");
  await expect(cards).toHaveCount(3);
  for (const [index, price] of ["USD 0", "USD 5", "USD 10"].entries()) {
    await expect(cards.nth(index)).toContainText(price);
  }
  await expect(cards.first()).toContainText("Hasta 2");
  await expect(cards.first().getByRole("link", { name: "Empieza gratis" })).toBeVisible();
  await cards.last().scrollIntoViewIfNeeded();
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways).toBeLessThanOrEqual(0);
  await expectNoViolations(page, "/es at 390");
  await context.close();
});

test("a legal page opened from the guide has a plain header (spec 036b FR-024)", async ({
  page,
}) => {
  await page.goto("/es/privacy?from=guide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
  const header = page.locator(".public-header");
  await expect(header.locator("img.brand-logo")).toBeVisible();
  await expect(header.getByRole("link")).toHaveCount(0);
  const footer = page.locator(".public-footer");
  await expect(footer.getByRole("link", { name: "Términos" })).toHaveAttribute(
    "href",
    "/es/terms?from=guide",
  );
  await expect(footer.getByRole("link", { name: "English" })).toHaveAttribute(
    "href",
    "/en/privacy?from=guide",
  );
  await expectNoViolations(page, "/es/privacy?from=guide");
});

test("legal lines stay short and the contents stay beside them (spec 036b FR-026)", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/es/terms");
  const widths = await page.evaluate(() => {
    const text = document.querySelector(".legal-text")!;
    const probe = document.createElement("div");
    probe.style.width = "68ch";
    text.querySelector("p")!.after(probe);
    const limit = probe.getBoundingClientRect().width;
    probe.remove();
    const widest = Math.max(
      ...[...document.querySelectorAll(".legal p, .legal li")].map(
        (node) => node.getBoundingClientRect().width,
      ),
    );
    return { limit, widest };
  });
  expect(widths.widest).toBeLessThanOrEqual(widths.limit + 1);

  const toc = page.locator(".legal-toc");
  const text = page.locator(".legal-text");
  expect((await toc.boundingBox())!.x).toBeLessThan((await text.boundingBox())!.x);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const stuck = (await toc.boundingBox())!;
  expect(stuck.y).toBeGreaterThanOrEqual(48);
  expect(stuck.y + stuck.height).toBeLessThanOrEqual(900);
  await context.close();
});

test("the privacy policy and the terms say what Guidesk does (US2)", async ({ page }) => {
  await page.goto("/es/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
  await expect(page.getByText(/^Última actualización: \d{1,2} de \w+ de \d{4}$/)).toBeVisible();
  for (const provider of [
    "Amazon Web Services",
    "us-east-1",
    "Anthropic",
    "Amazon SES",
    "Google",
    "Sentry",
  ]) {
    await expect(page.locator("#providers")).toContainText(provider);
  }
  // Spec 025: only these five providers, with no partner or payment provider.
  await expect(page.locator("#providers li")).toHaveCount(5);
  await expect(page.locator("#data-guests")).toContainText("preguntas que la guía no responde");
  await expect(page.locator("#retention")).toContainText("12 meses después de la salida");
  await expect(page.locator("#cookies")).toContainText("No usamos cookies de analítica");
  await expect(page.locator("#rights")).toContainText("30 días");
  await expect(page.locator("#ai")).toContainText("Nunca enviamos al proveedor de IA los códigos");

  await page.goto("/en/terms");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of service");
  await expect(page.locator("#law")).toContainText("laws of Costa Rica");
  await expect(page.locator("#payments")).toContainText("doesn't collect payments in the guide");
  await expect(page.locator("#service")).not.toContainText("copilot");
  await expect(page.locator("#assistant")).toContainText("not an emergency service");
  await expect(page.locator("section[id]")).toHaveCount(
    await page.locator(".legal-toc li").count(),
  );
});

test("sign-in and invitations show the consent line with both links (FR-009)", async ({ page }) => {
  await page.goto("/es/sign-in");
  const consent = page.locator(".consent-line");
  await expect(consent).toContainText("Al continuar, aceptas los");
  await expect(consent.getByRole("link", { name: "Términos" })).toHaveAttribute(
    "href",
    "/es/terms",
  );
  await expect(consent.getByRole("link", { name: "Política de privacidad" })).toHaveAttribute(
    "href",
    "/es/privacy",
  );

  await page.goto("/en/invite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.locator(".consent-line").getByRole("link", { name: "Terms" })).toHaveAttribute(
    "href",
    "/en/terms",
  );
});

test("robots and the sitemap list only the public pages (AC-SEC-005)", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /es$");
  expect(robots).toContain("Disallow: /");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => new URL(match[1]!).pathname,
  );
  expect(urls).toEqual(["/es", "/en", "/es/privacy", "/en/privacy", "/es/terms", "/en/terms"]);
});

test("the public pages have no WCAG A/AA violations", async ({ page }) => {
  for (const path of ["/es", "/en", "/es/privacy", "/en/terms"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoViolations(page, path);
  }
});
