import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { stepUpChallenge, user, type DbHandle } from "@guidesk/db";
import { renderSignInCode, toEmailLocale } from "@guidesk/emails";
import type { AuthSession, EmailAdapter } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { EMAIL_ADAPTER } from "../email/email.module.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { AssuranceService } from "./assurance.service.js";
import { LockoutNoticeService } from "./lockout-notice.service.js";
import { LockoutService, MAX_FAILURES, userKey } from "./lockout.service.js";

const CODE_TTL_MS = 10 * 60 * 1000;

/**
 * A 429 that says how long until it can work again, so the dialog can tell the user to stop
 * retrying (staging, 2026-12-14: the dialog showed a wrong-code error and the owner kept trying).
 */
function tooMany(detail: string, retryAfterSeconds: number | null): ApiProblem {
  return new ApiProblem(
    429,
    "rate_limited",
    detail,
    retryAfterSeconds ? { retryAfterSeconds, details: { retryAfterSeconds } } : {},
  );
}

/** The seconds left on a lock that ends on its own; null for a lock until staff lift it. */
function secondsUntil(until: Date | null): number | null {
  return until ? Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000)) : null;
}

/** A refused code, with why: no live code (`expired`), or one a newer code replaced. */
function refused(reason?: "expired" | "replaced"): ApiProblem {
  return new ApiProblem(
    403,
    "forbidden",
    "The code is invalid or expired.",
    reason ? { details: { reason } } : {},
  );
}

/** Step-up by email code, inside the current session (FR-011, research R5, T056). */
@Injectable()
export class StepUpService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
    private readonly lockout: LockoutService,
    private readonly lockoutNotice: LockoutNoticeService,
    private readonly assurance: AssuranceService,
    private readonly securityLog: SecurityLogService,
    private readonly rateLimit: RateLimitService,
  ) {}

  private hash(code: string): string {
    return createHmac("sha256", this.config.BETTER_AUTH_SECRET).update(code).digest("hex");
  }

  async challenge(auth: AuthSession): Promise<{ method: "email_otp"; expiresAt: string }> {
    const lock = await this.lockout.lockState(userKey(auth.user.id));
    if (lock) throw tooMany("Too many attempts. Try again later.", secondsUntil(lock.until));
    const limit = await this.rateLimit.consume(`step-up-send:${auth.user.id}`, 5, 3600);
    if (!limit.allowed) {
      throw tooMany("Too many codes requested. Try again later.", limit.retryAfterSeconds);
    }
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.handle.db.transaction(async (tx) => {
      // Only the newest code of a session works.
      await tx
        .update(stepUpChallenge)
        .set({ consumedAt: new Date() })
        .where(
          and(eq(stepUpChallenge.sessionId, auth.session.id), isNull(stepUpChallenge.consumedAt)),
        );
      await tx.insert(stepUpChallenge).values({
        userId: auth.user.id,
        sessionId: auth.session.id,
        codeHash: this.hash(code),
        expiresAt,
      });
    });
    const [owner] = await this.handle.db
      .select({ language: user.preferredLanguage })
      .from(user)
      .where(eq(user.id, auth.user.id))
      .limit(1);
    const rendered = await renderSignInCode(toEmailLocale(owner?.language), code);
    await this.email.send({ to: auth.user.email, ...rendered, template: "auth.signin_code" });
    return { method: "email_otp", expiresAt: expiresAt.toISOString() };
  }

  async verify(auth: AuthSession, code: string): Promise<{ strongAuthAt: string }> {
    const key = userKey(auth.user.id);
    const lock = await this.lockout.lockState(key);
    if (lock) throw tooMany("Too many attempts. Try again later.", secondsUntil(lock.until));
    const [challenge] = await this.handle.db
      .select()
      .from(stepUpChallenge)
      .where(
        and(
          eq(stepUpChallenge.sessionId, auth.session.id),
          isNull(stepUpChallenge.consumedAt),
          gt(stepUpChallenge.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(stepUpChallenge.createdAt))
      .limit(1);
    // Without a live code there is nothing to guess, so the attempt doesn't count toward the
    // lockout, as for sign-in codes (T103): the code expired, was used, or ran out of guesses.
    if (!challenge) throw refused("expired");
    const provided = Buffer.from(this.hash(code), "hex");
    // An earlier code of this session, replaced by a newer one («Enviarme un código» again) or
    // already used, isn't a guess either: it came from the owner's inbox. Say so, and count nothing
    // (staging, 2026-12-14: older codes locked the owner out).
    if (!timingSafeEqual(Buffer.from(challenge.codeHash, "hex"), provided)) {
      const [earlier] = await this.handle.db
        .select({ id: stepUpChallenge.id })
        .from(stepUpChallenge)
        .where(
          and(
            eq(stepUpChallenge.sessionId, auth.session.id),
            eq(stepUpChallenge.codeHash, provided.toString("hex")),
            ne(stepUpChallenge.id, challenge.id),
          ),
        )
        .limit(1);
      if (earlier) throw refused("replaced");
    }
    // Each code allows at most 5 guesses, counted atomically so parallel requests can't exceed
    // it (security review T103). An exhausted code is consumed.
    const [counted] = await this.handle.db
      .update(stepUpChallenge)
      .set({ attempts: sql`${stepUpChallenge.attempts} + 1` })
      .where(
        and(
          eq(stepUpChallenge.id, challenge.id),
          isNull(stepUpChallenge.consumedAt),
          lt(stepUpChallenge.attempts, MAX_FAILURES),
        ),
      )
      .returning({ attempts: stepUpChallenge.attempts });
    const expected = Buffer.from(challenge.codeHash, "hex");
    const matches = Boolean(counted) && timingSafeEqual(expected, provided);
    // Consuming is atomic too: two requests with the same code can't both succeed.
    const [consumed] =
      matches || !counted || counted.attempts >= MAX_FAILURES
        ? await this.handle.db
            .update(stepUpChallenge)
            .set({ consumedAt: new Date() })
            .where(and(eq(stepUpChallenge.id, challenge.id), isNull(stepUpChallenge.consumedAt)))
            .returning({ id: stepUpChallenge.id })
        : [];

    if (!matches || !consumed) {
      const failure = await this.lockout.recordFailure(key);
      await this.securityLog.record({
        type: "step_up.failed",
        outcome: "failure",
        actorUserId: auth.user.id,
        metadata: { method: "email_otp" },
      });
      if (failure.justLocked) {
        await this.lockoutNotice.notify(auth.user.id, key, "step_up");
      }
      throw refused();
    }

    await this.lockout.reset(key);
    const strongAuthAt = await this.assurance.markStepUp(
      auth.session.id,
      auth.user.id,
      "email_otp",
      false,
    );
    await this.securityLog.record({
      type: "step_up.succeeded",
      outcome: "success",
      actorUserId: auth.user.id,
      metadata: { method: "email_otp" },
    });
    return { strongAuthAt: strongAuthAt.toISOString() };
  }
}
