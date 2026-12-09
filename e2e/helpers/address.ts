import type { Page } from "@playwright/test";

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
