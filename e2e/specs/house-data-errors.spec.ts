import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US2, «Datos de la casa» errors and edge cases (FR-017, FR-018): the error summary
 * counts the fields in words; a health center's phone without its name is caught before saving; an
 * API field error shows by the field; a note of 200 emoji fits, as the counter says; a code the
 * new method doesn't use can be deleted; and a save over someone else's shows the conflict. All
 * data is fictional.
 */
const LOCKBOX = "5521";
const GATE = "418273";

const address = {
  country: "CR",
  districtCode: "10105",
  line1: "Calle Ficticia 45",
  unit: null,
  city: null,
  region: null,
  postalCode: null,
};

async function houseWithLockbox(page: Page): Promise<{ id: string; house: string }> {
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const properties = `/api/v1/workspaces/${me.lastWorkspaceId}/properties`;
  const created = await page.request.post(properties, {
    data: {
      name: "Casa Errores",
      addressLine1: "Calle Ficticia 45",
      city: "San José",
      country: "CR",
      pin: { latitude: 9.92, longitude: -84.05 },
      timeZone: "America/Costa_Rica",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 3,
      guideLanguages: ["es", "en"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const house = `${properties}/${id}/house`;
  // The sign-in is fresh, so saving a code asks for no identity check.
  const saved = await page.request.put(house, {
    data: {
      version: await versionOf(page, house),
      checkInTime: "15:00",
      checkoutTime: "11:00",
      wifi: { network: "CasaErrores" },
      accessMethod: "keybox",
      lockboxCode: LOCKBOX,
      checkInNote: null,
      address,
      pin: { latitude: 9.92, longitude: -84.05 },
      healthCenter: null,
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  return { id, house };
}

async function versionOf(page: Page, house: string): Promise<string> {
  return ((await (await page.request.get(house)).json()) as { version: string }).version;
}

test("house data: error summary, health center name, note limit, unused code, conflict", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("house-errors"));
  const { id, house } = await houseWithLockbox(page);
  await page.goto(`/es/properties/${id}/details`);
  await expect(page.getByRole("heading", { name: "Datos de la casa", level: 1 })).toBeVisible();
  const summary = page.getByRole("alert").filter({ hasText: /^Revisa/ });
  const save = page.getByRole("button", { name: "Guardar", exact: true });

  // A phone without the health center's name is caught before saving (S14).
  await page.locator("#house-healthCenter-phone").fill("2222 3333");
  await save.click();
  await expect(summary).toContainText("Revisa 1 campo:");
  await expect(summary.getByRole("link", { name: "Centro de salud" })).toHaveAttribute(
    "href",
    "#house-healthCenter-name",
  );
  await expect(page.locator("#house-healthCenter-name-error")).toHaveText(
    "Escribe el nombre del centro de salud, o borra su teléfono, horario y ubicación.",
  );
  await expect(page.getByText("Datos guardados.")).toHaveCount(0);

  // The API's own field error: the summary in words, never a message key (B2).
  await page.locator("#house-healthCenter-name").fill("EBAIS Ficticio");
  await page.locator("#house-healthCenter-phone").fill("12");
  await save.click();
  await expect(summary).toContainText("Revisa 1 campo:");
  await expect(page.locator("#house-healthCenter-phone-error")).toHaveText("Revisa este campo.");
  await expect(page.getByText(/properties\.house/)).toHaveCount(0);

  // 200 emoji are 200 characters for the counter, the API and the database (S16); the saved
  // lockbox code, unused by the new method, is deleted on request (NIT).
  await page.locator("#house-healthCenter-phone").fill("2222 3333");
  await page.getByRole("textbox", { name: "Nota de check-in" }).fill("🌴".repeat(200));
  await expect(page.getByText("Quedan 0 de 200 caracteres")).toBeVisible();
  await page.getByRole("radio", { name: "Código de portón" }).check();
  await expect(
    page.getByText("Código de la caja: guardado, pero este método de acceso no lo usa."),
  ).toBeVisible();
  await page.getByLabel("Borrarlo al guardar").check();
  await page.getByLabel("Código del portón").fill(GATE);
  await save.click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expect(page.getByText(/este método de acceso no lo usa/)).toHaveCount(0);

  // Spec 035 FR-016: the «Resumen» tab, not a back link to a sibling tab.
  await page.locator(".property-tabs").getByRole("link", { name: "Resumen" }).click();
  const overview = page.getByRole("region", { name: "Datos de la casa" });
  await expect(overview).toContainText("Código de portón");
  await expect(overview).toContainText("1 código guardado");
  await expect(overview.getByRole("button", { name: "Ver Código de la caja" })).toHaveCount(0);

  // Someone else saves while the form is open: the conflict message, nothing overwritten (S21).
  await page.goto(`/es/properties/${id}/details`);
  await expect(page.getByLabel("Nombre de la red")).toHaveValue("CasaErrores");
  const other = await page.request.put(house, {
    data: {
      version: await versionOf(page, house),
      checkInTime: "16:00",
      checkoutTime: "11:00",
      wifi: { network: "CasaErrores" },
      accessMethod: "gate",
      checkInNote: null,
      address,
      pin: { latitude: 9.92, longitude: -84.05 },
      healthCenter: null,
    },
  });
  expect(other.ok(), await other.text()).toBe(true);
  await page.getByLabel("Nombre de la red").fill("OtraRed");
  await save.click();
  await expect(
    page.getByText("Alguien guardó estos datos mientras editabas. Recarga la página para ver lo último."),
  ).toBeVisible();
  const after = (await (await page.request.get(house)).json()) as {
    checkInTime: string;
    wifi: { network: string };
  };
  expect(after).toMatchObject({ checkInTime: "16:00", wifi: { network: "CasaErrores" } });
});
