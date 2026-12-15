import { afterEach, describe, expect, it, vi } from "vitest";
import { emailStepUp, requestEmailStepUp } from "../lib/step-up";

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
