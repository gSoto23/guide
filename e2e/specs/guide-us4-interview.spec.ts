import { expect, test, type Page } from "@playwright/test";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { fillCostaRicaAddress, placePin } from "../helpers/address";

/**
 * Feature 003 US4 (quickstart 5, T084) with the interview v2 of feature 022, the fake model and
 * fake speech: the interview asks the heaviest missing topic first, saves a typed answer and moves
 * on at once while the draft is written, opens a protected field for a code topic, drafts a voice
 * note recorded from a fixture media stream (FR-037), keeps a typed code out of the draft
 * (AC-SEC-004) and offers to save it as a protected field, and leaves every draft for review.
 * Needs GUIDE_INTERVIEW_VOICE=true on the local API. All data is fictional.
 */
/**
 * A fixture media stream: a 440 Hz tone from Web Audio stands in for the microphone, so the
 * browser's real `MediaRecorder` records a real WebM file without a device or a system prompt.
 */
async function useFixtureMicrophone(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const tone = audio.createOscillator();
      const destination = audio.createMediaStreamDestination();
      tone.frequency.value = 440;
      tone.connect(destination);
      tone.start();
      return destination.stream;
    };
  });
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function signIn(page: Page, email: string) {
  await page.goto("/es/sign-in");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es\/onboarding/);
}

/** Types an answer to the current question and moves on (feature 022: "Guardar y seguir"). */
async function answer(page: Page, text: string) {
  await page.locator("#interview-answer").fill(text);
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
}

test("quickstart 5: the interview by text and voice, with codes kept out", async ({ page }) => {
  test.setTimeout(240_000);
  await useFixtureMicrophone(page);
  await signIn(page, uniqueEmail("guide-us4"));

  await page.goto("/es/properties/new");
  await page.getByRole("link", { name: "Empezar", exact: true }).click();
  await page.getByLabel(/^Nombre de la propiedad/).fill("Casa Tortuga");
  await page.getByLabel(/^País/).selectOption("CR");
  await fillCostaRicaAddress(page, "Calle Ficticia 321", "Puerto Viejo");
  await placePin(page, "Puerto Viejo");
  await page.getByLabel(/^Máximo de huéspedes/).fill("4");
  await expect(page.getByLabel(/^Zona horaria/)).toHaveValue("America/Costa_Rica");
  await page.getByRole("button", { name: "Guardar propiedad" }).click();
  await expect(page.getByRole("heading", { name: "Casa Tortuga", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Guía", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Casa Tortuga · Guía" })).toBeVisible();
  const guideUrl = page.url();

  // A block's «Entrevista ›» asks about that block only.
  await page.getByRole("link", { name: /^Wi-Fi/ }).click();
  await expect(page.getByRole("link", { name: "Entrevista ›" })).toHaveAttribute(
    "href",
    /\/guide\/interview\?section=wifi$/,
  );

  // The whole guide's interview asks the heaviest missing topic first (FR-034): how to get in.
  await page.goto(`${guideUrl}/interview`);
  await expect(page.getByRole("heading", { name: "Entrevista", level: 1 })).toBeVisible();
  await expect(page.getByText(/^Bienvenida y check-in · Quedan/)).toBeVisible();
  await expect(page.getByText(/No incluyas códigos ni contraseñas/)).toBeVisible();
  await answer(page, "Al llegar, abran el portón con el control que está en el buzón.");

  // The next question shows at once; a code topic opens a protected field (FR-038). Spec 044
  // FR-B01: the Wi-Fi is one question, the network and the password together.
  await expect(page.getByRole("heading", { name: "¿Cuál es el Wi-Fi de la casa?" })).toBeVisible();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Saltar" }).click();

  // A voice note from the fixture stream, transcribed by the fake speech (FR-037).
  await expect(page.getByText(/^Electrodomésticos y cómo usarlos · Quedan/)).toBeVisible();
  await page.getByRole("button", { name: /Grabar nota de voz/ }).click();
  await expect(page.getByText(/Grabando…/)).toBeVisible();
  await page.waitForTimeout(2_500);
  await page.getByRole("button", { name: "Detener" }).click();

  // A typed code never reaches the draft (AC-SEC-004); the screen offers a protected field.
  await expect(page.getByText(/^Emergencias y contactos · Quedan/)).toBeVisible({
    timeout: 45_000,
  });
  await answer(
    page,
    "Llamen a Marta, la vecina de la casa azul. La alarma se apaga con el código 4821.",
  );
  await expect(
    page.getByRole("heading", { name: "Encontramos una clave en tu respuesta" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Quitamos un código de tu respuesta/)).toBeVisible();
  await page.getByRole("button", { name: "Seguir sin guardarla" }).click();
  await expect(page.getByText(/4821/)).toHaveCount(0);

  // The three answers are written in the background and land in the guide.
  const answers = page.locator(".interview-answers li");
  await expect(answers.filter({ hasText: "En la guía" })).toHaveCount(3, { timeout: 60_000 });
  await page.getByRole("button", { name: "Terminar" }).first().click();
  await expect(page.getByText("Terminaste la entrevista.")).toBeVisible();

  // Drafts wait for review, labeled with their source (FR-005); the code stayed out.
  await page.goto(guideUrl);
  await page.getByRole("link", { name: /^Electrodomésticos y cómo usarlos/ }).click();
  await expect(page.getByText("De tu entrevista · Por revisar").first()).toBeVisible();
  await expect(page.getByText(/control remoto que está en la mesa de noche/).first()).toBeVisible();
  await page.goto(guideUrl);
  await page.getByRole("link", { name: /^Emergencias y contactos/ }).click();
  await expect(page.getByText(/Marta, la vecina/).first()).toBeVisible();
  await expect(page.getByText(/4821/)).toHaveCount(0);
});
