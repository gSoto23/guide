import { expect, test, type Page } from "@playwright/test";
import { fillCostaRicaAddress } from "../helpers/address";
import { signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 pin picker routes (research R10, FR-021, FR-022, AC-SEC-003): the start options open
 * «A mano» with a full page load, so its own Permissions-Policy lets «Usar mi ubicación» work; a
 * Costa Rica create without a distrito or otras señas shows its errors by the fields; the
 * duplicate-address warning works with the Costa Rica fields; and only the two picker routes
 * allow location and the Maps hosts. The location is a fictional point in San José.
 */
const HERE = { latitude: 9.9355, longitude: -84.0567 };

test.use({ geolocation: HERE, permissions: ["geolocation"] });

async function createProperty(page: Page): Promise<string> {
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const created = await page.request.post(`/api/v1/workspaces/${me.lastWorkspaceId}/properties`, {
    data: {
      name: "Casa Encabezados",
      addressLine1: "Calle Ficticia 77",
      city: "San José",
      country: "CR",
      pin: { latitude: 9.92, longitude: -84.05 },
      timeZone: "America/Costa_Rica",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 2,
      guideLanguages: ["es", "en"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  return ((await created.json()) as { id: string }).id;
}

test("«A mano» from the start options: location, Costa Rica errors and the duplicate warning", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("picker-blank"));

  // A document load, not a client-side fetch: the page's own headers apply (B4).
  await page.goto("/es/properties/new");
  const load = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/es/properties/new/blank" &&
      response.request().resourceType() === "document",
  );
  await page.getByRole("link", { name: /Empezar desde cero/ }).click();
  expect((await load).headers()["permissions-policy"]).toContain("geolocation=(self)");
  await expect(
    page.getByRole("heading", { name: "Confirma los datos de la propiedad" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Usar mi ubicación" }).click();
  await expect(page.getByText("Pin en 9.935500, -84.056700")).toBeVisible();
  await expect(page.getByText(/no dio permiso para tu ubicación/)).toHaveCount(0);

  // Costa Rica with no distrito and no otras señas: the errors show by those fields (B3).
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Guarumo");
  await page.getByLabel(/^País/).selectOption("CR");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.locator("#house-address-districtCode-error")).toHaveText(
    "Elige la provincia, el cantón y el distrito.",
  );
  await expect(page.locator("#house-address-line1-error")).toHaveText("Revisa este campo.");
  await expect(page.getByRole("combobox", { name: /^Distrito/ })).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await fillCostaRicaAddress(page, "Del parque 100 m sur", "Zapote");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Guarumo" })).toBeVisible();
  await expect(page.locator(".house-summary")).toContainText("Con pin en el mapa");
  await expect(page.locator(".house-summary")).toContainText("Zapote, San José, San José, 10105");

  // The same address again: the feature 002 warning, now from the Costa Rica fields (S19).
  await page.goto("/es/properties/new/blank");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Del parque 100 m sur", "Zapote");
  await page.getByLabel(/^Otras señas/).blur();
  await expect(
    page.getByText("Ya tienes una propiedad en esta dirección: Casa Guarumo."),
  ).toBeVisible();
});

test("only the picker routes allow location and the Maps hosts (AC-SEC-003)", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("picker-headers"));
  const id = await createProperty(page);

  for (const path of [
    "/es/properties/new/blank",
    // Spec 028 FR-008a: from a listing, the last step has the picker too.
    "/es/properties/new/listing",
    `/es/properties/${id}/details`,
  ]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    const policy = response.headers()["permissions-policy"] ?? "";
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(policy, path).toContain("geolocation=(self)");
    expect(policy, path).toContain("camera=()");
    expect(policy, path).toContain("microphone=()");
    expect(csp, path).toMatch(/script-src [^;]*'nonce-[^;]*https:\/\/maps\.googleapis\.com/);
    expect(csp, path).toMatch(/connect-src [^;]*https:\/\/maps\.gstatic\.com/);
    expect(csp, path).toContain("frame-src https://www.google.com");
    expect(csp, path).not.toMatch(/unsafe-eval|script-src [^;]*unsafe-inline|\*/);
  }

  for (const path of [
    "/es/properties",
    "/es/properties/new",
    `/es/properties/${id}`,
    `/es/properties/${id}/guide`,
    "/es/requests",
  ]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    const policy = response.headers()["permissions-policy"] ?? "";
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(policy, path).toContain("geolocation=()");
    expect(csp, path).toContain("script-src 'self' 'nonce-");
    expect(csp, path).not.toMatch(/googleapis|gstatic|www\.google\.com|frame-src|unsafe-eval/);
  }
});
