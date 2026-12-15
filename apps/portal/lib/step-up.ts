"use client";

import { ApiError, apiFetch } from "./api";
import { loadAuthClient } from "./auth-client";

export type StepUpMethod = "passkey" | "totp" | "email_otp";

/**
 * How one step-up try ended, so the dialog can say what to do next instead of one generic error
 * (staging, 2026-12-14: a lockout read as a wrong code, and the owner kept retrying).
 */
export type StepUpResult =
  | { ok: true }
  | { ok: false; reason: "wrong" | "replaced" | "expired" | "cancelled" | "failed" }
  | { ok: false; reason: "too_many"; retryAfterSeconds: number | null };

const OK: StepUpResult = { ok: true };

/** The result for a refused API call: a 429 says how long to wait, a 403 why the code failed. */
function refused(error: unknown): StepUpResult {
  if (!(error instanceof ApiError)) return { ok: false, reason: "failed" };
  const { status, retryAfterSeconds, reason } = error.problem;
  if (status === 429) {
    return {
      ok: false,
      reason: "too_many",
      retryAfterSeconds: typeof retryAfterSeconds === "number" ? retryAfterSeconds : null,
    };
  }
  if (status === 403) {
    return { ok: false, reason: reason === "replaced" || reason === "expired" ? reason : "wrong" };
  }
  return { ok: false, reason: "failed" };
}

/**
 * Runs one step-up method (FR-011, T063):
 * - passkey: a fresh passkey sign-in (new session, MFA-strength);
 * - totp: verifies the authenticator code for the current session;
 * - email_otp: verifies an emailed code for the current session.
 */
export async function passkeyStepUp(expectedUserId?: string): Promise<StepUpResult> {
  const auth = await loadAuthClient();
  const result = await auth.signIn.passkey();
  if (result?.error) {
    if (result.error.status === 429) {
      return { ok: false, reason: "too_many", retryAfterSeconds: null };
    }
    // The prompt was closed or refused (the library reports it as AUTH_CANCELLED or ERROR_*).
    const code = "code" in result.error ? result.error.code : "";
    return {
      ok: false,
      reason: code === "AUTH_CANCELLED" || code.startsWith("ERROR_") ? "cancelled" : "failed",
    };
  }
  // A passkey sign-in starts a new session for whoever owns the passkey. If that's someone else,
  // drop it rather than continue as them (T103).
  if (expectedUserId) {
    const after = await auth.getSession();
    if (after.data?.user.id !== expectedUserId) {
      await auth.signOut();
      return { ok: false, reason: "failed" };
    }
  }
  return OK;
}

/** The signed-in user's ID, for passkeyStepUp. */
export async function currentUserId(): Promise<string | undefined> {
  const session = await (await loadAuthClient()).getSession();
  return session.data?.user.id;
}

export async function totpStepUp(code: string): Promise<StepUpResult> {
  const result = await (await loadAuthClient()).twoFactor.verifyTotp({ code });
  if (!result.error) return OK;
  return result.error.status === 429
    ? { ok: false, reason: "too_many", retryAfterSeconds: null }
    : { ok: false, reason: "wrong" };
}

/** Emails a code; a new one replaces the session's earlier codes. */
export async function requestEmailStepUp(): Promise<StepUpResult> {
  try {
    await apiFetch("/api/v1/me/step-up/challenge", {
      method: "POST",
      body: { method: "email_otp" },
    });
    return OK;
  } catch (error) {
    return refused(error);
  }
}

export async function emailStepUp(code: string): Promise<StepUpResult> {
  try {
    await apiFetch("/api/v1/me/step-up/verify", {
      method: "POST",
      body: { method: "email_otp", code },
    });
    return OK;
  } catch (error) {
    return refused(error);
  }
}
