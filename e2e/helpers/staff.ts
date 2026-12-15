import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { runSql } from "./db";
import { signIn, uniqueEmail } from "./guest";
import { addVirtualAuthenticator } from "./webauthn";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * A dialog's button is on screen and nothing covers it: the page is no wider than the screen (a
 * wider one moved A5's dialogs off centre in mobile emulation on CI, PR #97), and Playwright's
 * actionability and hit-target checks pass without clicking.
 */
export async function expectReachable(page: Page, button: Locator): Promise<void> {
  const widths = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(widths[0], "the page is no wider than the screen").toBe(widths[1]);
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click({ trial: true, timeout: 5_000 });
}

/** Fails with the rule and its first targets when axe finds WCAG 2.2 AA problems. */
export async function expectNoViolations(page: Page, screen: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

/** Spec 028 SC-006: axe at a phone's 375 px and a desktop's 1280 px, then back to the page's size. */
export async function expectNoViolationsAtBothSizes(page: Page, screen: string): Promise<void> {
  const before = page.viewportSize();
  for (const size of [
    { width: 375, height: 812 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(size);
    // A width change can restart an entry animation (the guide's sheet is a centered dialog from
    // 48rem); axe would measure faded text mid-way. Scroll-driven animations never finish.
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((animation) => animation.timeline === document.timeline)
          .map((animation) => animation.finished.catch(() => undefined)),
      ),
    );
    await expectNoViolations(page, `${screen}, ${size.width} px`);
  }
  if (before) await page.setViewportSize(before);
}

/** Gives a fictional account the Guidesk staff role, as `staff:grant` does (spec 027 FR-001). */
export function grantStaff(email: string): void {
  runSql(`UPDATE "user" SET is_staff = true, updated_at = now() WHERE lower(email) = lower($1)`, [
    email,
  ]);
}

/**
 * A staff member signed in with a passkey (spec 027 FR-003): signs up with an emailed code, gets the
 * staff role, adds a passkey on a virtual authenticator, signs out and back in with it. The
 * authenticator stays on the page for later confirmations.
 */
export async function signInAsStaff(page: Page, prefix = "staff"): Promise<string> {
  await addVirtualAuthenticator(page);
  const email = uniqueEmail(prefix);
  await signIn(page, email);
  grantStaff(email);
  await page.goto("/es/settings/security");
  await page.getByRole("button", { name: "Agregar passkey" }).click();
  await expect(page.getByText("Passkey agregada.")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/es\/sign-in/);
  await page.getByRole("button", { name: "Entrar con passkey" }).click();
  await expect(page).not.toHaveURL(/\/es\/sign-in/);
  return email;
}

/** Opens the admin portal; it lands on «Resumen» (spec 033 FR-001). */
export async function openAdmin(page: Page, path = ""): Promise<void> {
  await page.goto(`/es/admin${path}`);
  if (!path) await expect(page.getByRole("heading", { name: "Resumen", level: 1 })).toBeVisible();
}

/**
 * A business made through the admin API with the staff member's session, for specs that need one.
 * Its pin is in La Fortuna, so its zone is La Fortuna (spec 028 FR-007).
 */
export async function createBusiness(
  page: Page,
  name: string,
  category: "food" | "tours" | "souvenirs",
): Promise<string> {
  const response = await page.request.post("/api/v1/admin/businesses", {
    data: {
      name,
      category,
      contractSignedOn: null,
      address: null,
      pin: { latitude: 10.4678, longitude: -84.6427 },
      hours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
      links: { instagram: null, tiktok: null, website: null },
      booking: { enabled: false, whatsapp: null, asksTime: false, asksParty: false },
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}
