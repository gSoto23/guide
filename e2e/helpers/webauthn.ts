import type { Page } from "@playwright/test";

/**
 * Adds a virtual platform authenticator with user verification to a Chromium page, so passkey
 * registration and sign-in can run in CI (research R14).
 */
export async function addVirtualAuthenticator(page: Page): Promise<() => Promise<void>> {
  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");
  const { authenticatorId } = await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return async () => {
    await client.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  };
}

/**
 * Staging, 2026-12-14: LastPass draws its «Log in with a passkey» picker into the page, not in the
 * browser's own window, so the modal step-up dialog left it unclickable. This stands in for it: a
 * passkey request waits for a button that the page shows top right: «Log in with a passkey» uses
 * the virtual authenticator, «Close the passkey picker» refuses. Add it after the passkey sign-in.
 */
export async function addPagePasskeyPicker(page: Page): Promise<void> {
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
