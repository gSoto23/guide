import { expect, test, type Page } from "@playwright/test";
import { runSql } from "../helpers/db";
import { signIn, uniqueEmail } from "../helpers/guest";
import { latestCodeFor } from "../helpers/mailpit";
import { expectNoViolations } from "../helpers/staff";

/**
 * The step-up dialog is a modal (`<dialog>` with `showModal()`): on a 393 × 852 phone, after the
 * API answers STEP_UP_REQUIRED, it opens in view however far down the page the action was, with
 * focus on its title; Escape and «Cancelar» close it and focus goes back to the button that asked;
 * a code confirms it and the action goes on. Fictional accounts only.
 */

/** Moves the session's last confirmation 11 minutes back, past the 10-minute window. */
function ageConfirmation(email: string) {
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '11 minutes'
      WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower($1))`,
    [email],
  );
}

async function expectOpenInView(page: Page, title: string) {
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("heading", { name: title })).toBeFocused();
  return dialog;
}

test("the step-up dialog opens in view on a phone, and closes back to its button", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("modal-stepup");
  await signIn(page, email);
  ageConfirmation(email);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/es/settings/security");
  const enable = page.getByRole("button", { name: "Activar app de autenticación" });

  await enable.click();
  await expectOpenInView(page, "Confirma que eres tú");
  await expectNoViolations(page, "step-up dialog at 393 px");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(enable).toBeFocused();

  await enable.click();
  const dialog = await expectOpenInView(page, "Confirma que eres tú");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(enable).toBeFocused();

  // Confirmed with an emailed code, the action it stopped goes on.
  const before = await latestCodeFor(email);
  await enable.click();
  const again = await expectOpenInView(page, "Confirma que eres tú");
  await again.getByRole("button", { name: "Enviarme un código por email" }).click();
  await expect.poll(() => latestCodeFor(email), { timeout: 20_000 }).not.toBe(before);
  await again.getByLabel("Código de 6 dígitos").fill(await latestCodeFor(email));
  await again.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Agrega esta clave en tu app de autenticación:")).toBeVisible();
});
