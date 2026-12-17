import { expect, test, type Page } from "@playwright/test";
import { runSql } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { addVirtualAuthenticator } from "../helpers/webauthn";

const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://localhost:8025";

/** Ages the session's last confirmation, so the next stay link asks for it again (FR-011). */
function staleStepUp(email: string) {
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '1 day'
     WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower($1))`,
    [email],
  );
}

/** The 6-digit code in the `count`-th email to `address` (the newest once there are that many). */
async function codeInEmail(address: string, count: number): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}&limit=50`,
    );
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    if (messages.length >= count) {
      const message = await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`);
      const { Text } = (await message.json()) as { Text: string };
      const code = Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No email number ${count} for ${address}`);
}

async function openStayLinks(page: Page, email: string) {
  const guide = await publishGuide(page);
  await addStay(page, guide, -1);
  staleStepUp(email);
  await page.goto(`/es/properties/${guide.propertyId}/share`);
  await page.getByRole("button", { name: "Copiar enlace de estadía" }).click();
  await expect(page.getByRole("dialog", { name: "Confirma que eres tú" })).toBeVisible();
}

test("a passkey confirms it's you, and the stay link is copied", async ({ page }) => {
  const removeAuthenticator = await addVirtualAuthenticator(page);
  const email = uniqueEmail("step-up-passkey");
  await signIn(page, email);
  await page.goto("/es/settings/security");
  await page.getByRole("button", { name: "Agregar passkey" }).click();
  await expect(page.getByText("Passkey agregada.")).toBeVisible();

  await openStayLinks(page, email);
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".stay-row .share-url code")).toContainText("http");
  // Spec 038 FR-063: the step signed in again, and this browser is still one open session.
  await page.goto("/es/settings/security");
  const sessions = page.getByRole("region", { name: "Sesiones abiertas" }).locator(".setting-row");
  await expect(sessions).toHaveCount(1);
  await expect(sessions).toContainText("Este dispositivo");
  await removeAuthenticator();
});

/**
 * Staging, 2026-12-14: LastPass draws its «Log in with a passkey» picker into the page, not in the
 * browser's own window, so the modal step-up dialog left it unclickable. This stands in for it: a
 * passkey request waits for a button that the page shows top right.
 */
async function addPagePasskeyPicker(page: Page) {
  await page.addInitScript(() => {
    const credentials = navigator.credentials;
    const get = credentials.get.bind(credentials);
    credentials.get = (options) => {
      if (options?.mediation === "conditional") return get(options);
      return new Promise((resolve, reject) => {
        const picker = document.createElement("div");
        picker.style.cssText =
          "position:fixed;top:8px;right:8px;z-index:2147483647;padding:8px;background:#fff";
        const use = document.createElement("button");
        use.type = "button";
        use.textContent = "Log in with a passkey";
        use.onclick = () => {
          picker.remove();
          get(options).then(resolve, reject);
        };
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.textContent = "Close the passkey picker";
        dismiss.onclick = () => {
          picker.remove();
          reject(new DOMException("The picker was closed.", "NotAllowedError"));
        };
        picker.append(use, dismiss);
        document.body.append(picker);
      });
    };
  });
}

test("a passkey picker drawn into the page by a password manager works (staging, 2026-12-14)", async ({
  page,
}) => {
  const removeAuthenticator = await addVirtualAuthenticator(page);
  const email = uniqueEmail("step-up-picker");
  await signIn(page, email);
  await page.goto("/es/settings/security");
  await page.getByRole("button", { name: "Agregar passkey" }).click();
  await expect(page.getByText("Passkey agregada.")).toBeVisible();
  await addPagePasskeyPicker(page);

  await openStayLinks(page, email);
  const dialog = page.getByRole("dialog", { name: "Confirma que eres tú" });
  const isModal = () => dialog.evaluate((element) => element.matches(":modal"));

  // While the passkey request waits, the dialog isn't modal, so the page's picker can be clicked.
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Confirma con tu passkey en la ventana de tu navegador o de tu gestor de contraseñas.",
  );
  expect(await isModal()).toBe(false);
  // Closing the picker: the dialog is modal again and says so.
  await page.getByRole("button", { name: "Close the passkey picker" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "No se confirmó con la passkey. Vuelve a intentarlo o usa otro método.",
  );
  expect(await isModal()).toBe(true);

  // Using it: the stay link is copied.
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await page.getByRole("button", { name: "Log in with a passkey" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".stay-row .share-url code")).toContainText("http");
  await removeAuthenticator();
});

test("an emailed code confirms it's you, and the stay link is copied", async ({ page }) => {
  const email = uniqueEmail("step-up-email");
  await signIn(page, email);
  await openStayLinks(page, email);
  await page.getByRole("button", { name: "Enviarme un código por correo" }).click();
  // The sign-in code was the first email; the step-up code is the second.
  const code = await codeInEmail(email, 2);
  await page.getByLabel("Código de 6 dígitos").fill(code);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".stay-row .share-url code")).toContainText("http");
});

test("a passkey is added two days after signing in, and then another (spec 038 FR-054)", async ({
  page,
}) => {
  const removeFirst = await addVirtualAuthenticator(page);
  const email = uniqueEmail("step-up-old");
  await signIn(page, email);
  /** Two days go by: the sign-in and the last confirmation are that old. */
  const twoDaysGoBy = () => {
    runSql(
      `UPDATE session SET created_at = now() - interval '2 days'
       WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower($1))`,
      [email],
    );
    staleStepUp(email);
  };
  twoDaysGoBy();
  await page.goto("/es/settings/security");
  const dialog = page.getByRole("dialog", { name: "Confirma que eres tú" });
  const passkeys = page.locator(".setting-row").filter({ hasText: /Agregada el / });

  // With no passkey yet, an emailed code says who it is.
  await page.getByRole("button", { name: /^Agregar passkey/ }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Enviarme un código por correo" }).click();
  await dialog.getByLabel("Código de 6 dígitos").fill(await codeInEmail(email, 2));
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Passkey agregada.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(passkeys).toHaveCount(1);

  // With one, only that passkey does, and the new one is kept in another device.
  twoDaysGoBy();
  await page.reload();
  await expect(passkeys).toHaveCount(1);
  await page.getByRole("button", { name: /^Agregar otra passkey/ }).click();
  await expect(dialog.getByRole("button", { name: "Usar mi passkey" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /código por correo/ })).toHaveCount(0);
  let removeSecond = async () => {};
  await page.route("**/api/auth/passkey/generate-register-options*", async (route) => {
    await removeFirst();
    removeSecond = await addVirtualAuthenticator(page);
    await route.continue();
  });
  await dialog.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(page.getByText("Passkey agregada.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(passkeys).toHaveCount(2);
  await removeSecond();
});

test("each refused code says why, and a lockout says how long to wait (staging, 2026-12-14)", async ({
  page,
}) => {
  const email = uniqueEmail("step-up-refused");
  await signIn(page, email);
  await openStayLinks(page, email);
  await page.getByRole("button", { name: "Enviarme un código por correo" }).click();
  const first = await codeInEmail(email, 2);
  await expect(page.getByRole("status")).toContainText("solo sirve el más reciente");
  await page.getByRole("button", { name: "Enviar otro código" }).click();
  const newest = await codeInEmail(email, 3);
  const wrong = ["000000", "111111", "222222"].find((code) => code !== first && code !== newest)!;
  const field = page.getByLabel("Código de 6 dígitos");
  const alert = page.getByRole("dialog").getByRole("alert");

  async function tryCode(code: string) {
    await field.fill(code);
    await Promise.all([
      page.waitForResponse((response) => response.url().includes("/me/step-up/verify")),
      page.getByRole("button", { name: "Confirmar" }).click(),
    ]);
  }

  // An earlier email's code is refused as replaced, and counts nothing.
  if (first !== newest) {
    await tryCode(first);
    await expect(alert).toHaveText(
      "Ese código ya no sirve porque pediste uno más nuevo. Usa el del último correo.",
    );
  }
  // Five wrong codes lock the account; the next try says how long to wait.
  for (let i = 0; i < 5; i += 1) {
    await tryCode(wrong);
    await expect(alert).toHaveText(
      "El código no es correcto. Revisa el último correo que te enviamos.",
    );
  }
  await tryCode(newest);
  await expect(alert).toHaveText(
    "Demasiados intentos. Por seguridad, espera 15 minutos antes de volver a intentarlo.",
  );
});

