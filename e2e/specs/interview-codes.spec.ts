import { expect, test, type Page } from "@playwright/test";
import { runSql } from "../helpers/db";
import { guestLink, signIn, uniqueEmail, type PublishedGuide } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 044 Part B (FR-B01 to FR-B08, image 3), one kind of code at a time, from the interview to
 * the guest: the entry question is one choice whose label follows it, with no «Nombre» or «Clave»;
 * a door code leaves a block naming it in the draft; codes found in an answer are saved as a gate
 * code, a keybox code or «Otro» (which asks what it is for); the Wi-Fi asks the network and the
 * password together, the network prefilled. A gate or keybox code and the Wi-Fi reach guests at
 * once; a door code and «Otro» once the guide is published, and «Campos protegidos» says so until
 * then. The guest's stay link shows every one. All codes and names are fictional.
 */
const DOOR = "5521";
const GATE = "7788";
const LOCKBOX = "3344";
const ROUTER = "9090";
const WIFI = "RioCeleste-5528";
const PHONE = { width: 390, height: 844 };

/** Types an answer to the current question and moves on. */
async function answer(page: Page, text: string) {
  await page.locator("#interview-answer").fill(text);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
}

/**
 * Skips photo questions up to the next text question. Each step waits for a question to be drawn
 * (a text box or a photo's hint) before choosing, and after «Saltar» for its heading to change. The
 * old loop looked once, while the interview was still loading after a saved code: it skipped the Wi-Fi
 * section's last text question, and the end card has no «Saltar» to wait for (CI, 2026-12-28).
 */
async function nextTextQuestion(page: Page) {
  const text = page.locator("#interview-answer");
  const photo = page.getByText("Agrega la foto o el video aquí");
  const heading = page.locator("section.interview h2").first();
  for (let tries = 0; tries < 6; tries += 1) {
    await expect(text.or(photo)).toBeVisible();
    if (await text.isVisible()) return;
    const asked = (await heading.textContent()) ?? "";
    await page.getByRole("button", { name: "Saltar" }).click();
    await expect(heading).not.toHaveText(asked);
  }
  await expect(text).toBeVisible();
}

/** An answer with a code: the code is taken out and the screen offers to save it. */
async function saveFoundCode(page: Page, sentence: string, kind: string) {
  await nextTextQuestion(page);
  await answer(page, sentence);
  await expect(page.getByRole("heading", { name: "Encontramos una clave en tu respuesta" })).toBeVisible();
  await page.getByRole("radio", { name: kind, exact: true }).check();
}

test("spec 044 B: codes saved in the interview reach the guest", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("interview-codes"));
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const ws = `/api/v1/workspaces/${me.lastWorkspaceId}`;
  const created = await page.request.post(`${ws}/properties`, {
    data: {
      name: "Casa Río Celeste",
      addressLine1: "Calle Ficticia 77",
      city: "Sámara",
      country: "CR",
      timeZone: "America/Costa_Rica",
      pin: { latitude: 9.8818, longitude: -85.5302 },
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 4,
      guideLanguages: ["es"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const propertyId = ((await created.json()) as { id: string }).id;
  const base = `${ws}/properties/${propertyId}`;
  runSql(`UPDATE property SET wifi_network = 'CasaRio-5G' WHERE id = $1`, [propertyId]);
  const guidePath = `/es/properties/${propertyId}/guide`;

  // Llegada: the steps first, then «¿Con qué código entran?» (FR-B02).
  await page.goto(`${guidePath}/interview?section=arrival`);
  await expect(page.getByText(/^Bienvenida y check-in · Quedan/)).toBeVisible();
  await nextTextQuestion(page);
  await answer(page, "Al llegar, sigan recto hasta la casa azul y entren por el jardín.");
  await expect(page.getByRole("heading", { name: "¿Con qué código entran?" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Caja de llaves" })).toBeChecked();
  await expect(page.getByLabel("Código de la caja de llaves", { exact: true })).toBeVisible();
  await expect(page.getByText("Nombre (opcional)")).toHaveCount(0);
  await expect(page.getByLabel("Clave", { exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: "Portón" }).check();
  await expect(page.getByLabel("Código del portón", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Puerta" }).check();
  const door = page.getByLabel("Código de la puerta", { exact: true });
  await expect(door).toHaveAttribute("type", "password");
  await door.fill(DOOR);
  await page.getByRole("button", { name: "Mostrar", exact: true }).click();
  await expect(door).toHaveAttribute("type", "text");
  await expect(page.getByText("Te pediremos confirmar que eres tú antes de guardar.")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "the entry code question");
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByText("Guardamos el código protegido.")).toBeVisible();

  // Codes typed in answers: a gate code and a keybox code go to the house (FR-B05).
  await saveFoundCode(page, "Desde la calle, el portón abre con el código 7788.", "Portón");
  await page.getByLabel("Código del portón", { exact: true }).fill(GATE);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByText("Guardamos el código protegido.")).toBeVisible();
  await saveFoundCode(page, "Si llegan antes, la caja de llaves tiene el código 3344.", "Caja de llaves");
  await page.getByLabel("Código de la caja de llaves", { exact: true }).fill(LOCKBOX);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByText("Guardamos el código protegido.")).toBeVisible();

  // Wi-Fi: one question, the network prefilled (FR-B01).
  await page.goto(`${guidePath}/interview?section=wifi`);
  await expect(page.getByRole("heading", { name: "¿Cuál es el Wi-Fi de la casa?" })).toBeVisible();
  await expect(page.getByLabel("Nombre de la red")).toHaveValue("CasaRio-5G");
  await page.getByLabel("Contraseña", { exact: true }).fill(WIFI);
  await expect(
    page.getByText("Se guarda protegida: solo se ve con el enlace de la reserva."),
  ).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "the Wi-Fi question");
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByText("Guardamos el código protegido.")).toBeVisible();

  // «Otro» asks what it is for (FR-B02).
  await saveFoundCode(page, "Si el Wi-Fi falla, el router abre con la clave 9090.", "Otro");
  await page.getByLabel("¿Para qué es?").fill("Router");
  await page.getByLabel("Código", { exact: true }).fill(ROUTER);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page.getByText("Guardamos el código protegido.")).toBeVisible();

  // The house: the access method followed, nothing is missing (FR-B05, FR-B06).
  const house = (await (await page.request.get(`${base}/house`)).json()) as {
    accessMethod: string;
    missingCodes: string[];
    codes: { gate: { set: boolean } | null; lockbox: { set: boolean } | null };
    wifi: { network: string; password: { set: boolean; public: boolean } | null };
  };
  expect(house.accessMethod).toBe("gate_keybox");
  expect(house.missingCodes).toEqual([]);
  expect(house.codes.gate?.set && house.codes.lockbox?.set).toBe(true);
  expect(house.wifi).toMatchObject({ network: "CasaRio-5G", password: { set: true, public: false } });

  // «Campos protegidos»: the door code and «Router» wait for the next publish (FR-B08).
  await page.goto(`${guidePath}/locked-fields`);
  const item = (label: string) => page.getByRole("listitem").filter({ hasText: label });
  const notYet = "Tus huéspedes no lo ven todavía";
  await expect(item("Código de puerta")).toContainText(notYet);
  await expect(item("Router")).toContainText(notYet);
  // Both are named in the draft, so the screen says what to do: publish.
  await expect(item("Código de puerta")).toContainText("Lo verán cuando publiques la guía.");
  await expect(item("Router")).toContainText("Lo verán cuando publiques la guía.");
  for (const label of ["Código de portón", "Código de caja de llaves", "Contraseña de Wi-Fi"]) {
    await expect(item(label)).not.toContainText(notYet);
  }
  for (const value of [DOOR, GATE, LOCKBOX, ROUTER, WIFI]) {
    expect(await page.content()).not.toContain(value);
  }

  const check = (await (await page.request.get(`${base}/guide/publish-check`)).json()) as {
    revisionHash: string;
  };
  const published = await page.request.post(`${base}/guide/publish`, {
    data: { expectedRevisionHash: check.revisionHash },
  });
  expect(published.ok(), await published.text()).toBe(true);
  await page.reload();
  await expect(item("Router")).toBeVisible();
  await expect(page.getByText(notYet)).toHaveCount(0);

  // The guest, inside the stay: every code shows.
  const guide: PublishedGuide = { workspaceId: me.lastWorkspaceId, propertyId, lockboxId: "", base };
  const link = await guestLink(page, guide);
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  const arrival = guest.locator("details.arrival");
  await arrival.getByRole("link", { name: /^Check-in/ }).click();
  const checkIn = guest.getByRole("dialog", { name: "Check-in" });
  // A shown code takes its button's place, so each turn shows the first one left.
  const shows = checkIn.getByRole("button", { name: "Mostrar código" });
  await expect(shows).toHaveCount(2);
  await shows.first().click();
  await expect(shows).toHaveCount(1);
  await shows.first().click();
  await expect(shows).toHaveCount(0);
  await expect(checkIn).toContainText(GATE);
  await expect(checkIn).toContainText(LOCKBOX);
  await checkIn.getByRole("button", { name: "Cerrar" }).click();
  await arrival.getByRole("link", { name: /^Wi-Fi/ }).click();
  const wifi = guest.getByRole("dialog", { name: "Wi-Fi" });
  await expect(wifi.getByText("CasaRio-5G")).toBeVisible();
  await wifi.getByRole("button", { name: "Mostrar código" }).click();
  await expect(wifi).toContainText(WIFI);

  // The door code and «Router» are in their blocks, as chips that show in place.
  const reveal = async (tile: string, sentence: string, value: string) => {
    await guest.goto(link);
    await guest.locator("a.tile", { hasText: tile }).click();
    const chip = guest.locator("p", { hasText: sentence }).locator(".locked-chip");
    await chip.getByRole("button", { name: "Mostrar código" }).click();
    await expect(chip.locator(".locked-value")).toContainText(value);
  };
  await reveal("Bienvenida y check-in", "Código de puerta:", DOOR);
  await reveal("Wi-Fi", "Router:", ROUTER);
  await context.close();
});
