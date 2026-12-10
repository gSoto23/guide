import { expect, type Page } from "@playwright/test";

/** Distrito codes of the fictional houses' towns (spec 026, official list in `cr-divisions`). */
const DISTRICTS: Record<string, string> = {
  Cahuita: "70403",
  Golfito: "60701",
  Jacó: "61101",
  // La Fortuna, San Carlos, Alajuela: the first zone of the business network (spec 027).
  "La Fortuna": "21007",
  Liberia: "50101",
  Nosara: "50206",
  // Puerto Viejo de Talamanca sits in the Cahuita distrito.
  "Puerto Viejo": "70403",
  Sámara: "50205",
  Tamarindo: "50309",
  Zapote: "10105",
};

/**
 * Fills a Costa Rica address in the facts or house data form (spec 026, FR-020): provincia, cantón
 * and distrito from the lists, then otras señas.
 */
export async function fillCostaRicaAddress(page: Page, signs: string, town: string) {
  const code = DISTRICTS[town];
  if (!code) throw new Error(`No distrito code for ${town}`);
  // The selects sit inside their labels, so they are found by role and accessible name.
  await page
    .getByRole("combobox", { name: "Provincia", exact: true })
    .selectOption(code.slice(0, 1));
  await page.getByRole("combobox", { name: "Cantón", exact: true }).selectOption(code.slice(0, 3));
  await page.getByRole("combobox", { name: "Distrito", exact: true }).selectOption(code);
  await page.getByLabel(/^Otras señas/).fill(signs);
}

/** Near the towns' centers, for the fictional houses' pins (spec 028 FR-008a). */
const TOWN_PINS: Record<string, { latitude: number; longitude: number }> = {
  Cahuita: { latitude: 9.7378, longitude: -82.8414 },
  Golfito: { latitude: 8.639, longitude: -83.181 },
  Jacó: { latitude: 9.6155, longitude: -84.629 },
  "La Fortuna": { latitude: 10.472, longitude: -84.643 },
  Liberia: { latitude: 10.6346, longitude: -85.4377 },
  Nosara: { latitude: 9.9764, longitude: -85.6528 },
  "Puerto Viejo": { latitude: 9.6563, longitude: -82.7537 },
  Sámara: { latitude: 9.8818, longitude: -85.5302 },
  Tamarindo: { latitude: 10.2993, longitude: -85.8371 },
  Zapote: { latitude: 9.9203, longitude: -84.0592 },
};

/**
 * Places a new house's pin in the facts form by pasting the town's coordinates (spec 028 FR-008a:
 * every new house has its pin), the way a host pastes them without the map.
 */
export async function placePin(page: Page, town: string) {
  const pin = TOWN_PINS[town];
  if (!pin) throw new Error(`No pin for ${town}`);
  await page
    .getByLabel("Enlace de Google Maps o Waze, o coordenadas")
    .fill(`${pin.latitude}, ${pin.longitude}`);
  await page.getByRole("button", { name: "Pegar enlace" }).click();
  await expect(
    page.getByText(`Pin en ${pin.latitude.toFixed(6)}, ${pin.longitude.toFixed(6)}`),
  ).toBeVisible();
}
