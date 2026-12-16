import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { StepUpDialog } from "../components/step-up-dialog";
import { emailStepUp, requestEmailStepUp, type StepUpMethod } from "../lib/step-up";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(status: number, body: object = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

/**
 * Staging, 2026-12-14: every refusal read «No pudimos confirmar tu identidad», a lockout included,
 * so the owner kept retrying. Each one now says why.
 */
describe("step-up results", () => {
  it("passes a confirmed code", async () => {
    answer(200, { strongAuthAt: "2026-12-14T12:00:00.000Z" });
    await expect(emailStepUp("123456")).resolves.toEqual({ ok: true });
  });

  it.each([
    [{}, "wrong"],
    [{ reason: "replaced" }, "replaced"],
    [{ reason: "expired" }, "expired"],
  ])("reads a refused code %j as %s", async (extra, reason) => {
    answer(403, { code: "forbidden", ...extra });
    await expect(emailStepUp("123456")).resolves.toEqual({ ok: false, reason });
  });

  it("reads a lock or the send limit as too many tries, with the wait", async () => {
    answer(429, { code: "rate_limited", retryAfterSeconds: 840 });
    await expect(emailStepUp("123456")).resolves.toEqual({
      ok: false,
      reason: "too_many",
      retryAfterSeconds: 840,
    });
    answer(429, { code: "rate_limited" });
    await expect(requestEmailStepUp()).resolves.toEqual({
      ok: false,
      reason: "too_many",
      retryAfterSeconds: null,
    });
  });

  it("reads anything else as a failure", async () => {
    answer(500, { code: "internal_error" });
    await expect(emailStepUp("123456")).resolves.toEqual({ ok: false, reason: "failed" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    );
    await expect(requestEmailStepUp()).resolves.toEqual({ ok: false, reason: "failed" });
  });
});

function dialog(methods: StepUpMethod[], body?: string): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(StepUpDialog, {
        methods,
        body,
        onDone: () => undefined,
        onCancel: () => undefined,
      }),
    }),
  );
}

/** Spec 036a FR-034 (M-22): the admin door offers only the passkey, as the main action. */
describe("step-up dialog", () => {
  it("makes a lone passkey the filled button, with the screen's own reason", () => {
    const html = dialog(["passkey"], "El portal de admin pide tu passkey cada 12 horas.");
    expect(html).toMatch(/class="button button-primary"[^>]*>Usar mi passkey</);
    expect(html).toContain("El portal de admin pide tu passkey cada 12 horas.");
    expect(html).not.toContain("Por seguridad, confirma tu identidad para continuar.");
  });

  it("keeps a choice of methods as equal, quieter buttons", () => {
    const html = dialog(["passkey", "email_otp"]);
    expect(html).toMatch(/class="button button-secondary"[^>]*>Usar mi passkey</);
    expect(html).toMatch(/class="button button-secondary"[^>]*>Enviarme un código por correo</);
  });
});
