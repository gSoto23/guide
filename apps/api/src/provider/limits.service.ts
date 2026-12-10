import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt } from "drizzle-orm";
import type { ProviderLock } from "@guidesk/contracts";
import { auditWarning, type DbHandle } from "@guidesk/db";
import {
  ACCESS_LOCK_POLICY,
  BUSINESS_PAUSE_POLICY,
  PROVIDER_WRITES_PER_ACCESS,
  PROVIDER_WRITES_WINDOW_SECONDS,
  SECOND_PAUSE_DAYS,
  VALIDATION_WINDOW_SECONDS,
  VALIDATIONS_PER_ACCESS,
  type AuditWarningRule,
} from "@guidesk/domain";
import { LockoutService } from "../auth/lockout.service.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";

/** Lockout keys: no email or code in them (SEC-20). */
const accessLockKey = (accessId: string) => `provider:access:${accessId}`;
const businessPauseKey = (businessId: string) => `provider:business:${businessId}`;

interface Access {
  businessId: string;
  accessId: string;
}

/**
 * Validation limits, access locks, business pauses and the write limit (spec 029 FR-014, research
 * R4; SEC-22, SEC-24). Counters and audit warnings go through the system handle: no business may
 * write or read them. A business pause outranks an access lock, since it stops every access.
 */
@Injectable()
export class ProviderLimitsService {
  constructor(
    private readonly lockout: LockoutService,
    private readonly rateLimit: RateLimitService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async lockOf(access: Access): Promise<ProviderLock | null> {
    const pauseKey = businessPauseKey(access.businessId);
    const lockKey = accessLockKey(access.accessId);
    const states = await this.lockout.lockStates([pauseKey, lockKey]);
    const pause = states.get(pauseKey);
    const lock = states.get(lockKey);
    const found = pause
      ? { state: pause, scope: "business" as const }
      : lock && { state: lock, scope: "access" as const };
    if (!found) return null;
    return {
      until: found.state.until?.toISOString() ?? null,
      scope: found.scope,
      staff: found.state.until === null,
    };
  }

  /** Before a validation: the per-access rate, then any lock or pause (429 each). */
  async beforeValidation(access: Access): Promise<void> {
    const lock = await this.lockOf(access);
    if (lock) {
      throw new ApiProblem(
        429,
        lock.scope === "business" ? "business_paused" : "access_locked",
        undefined,
        { details: { until: lock.until } },
      );
    }
    const rate = await this.rateLimit.consume(
      `provider:validate:${access.accessId}`,
      VALIDATIONS_PER_ACCESS,
      VALIDATION_WINDOW_SECONDS,
    );
    if (!rate.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: rate.retryAfterSeconds,
        details: { retryAfterSeconds: rate.retryAfterSeconds },
      });
    }
  }

  /**
   * After an unknown code: counts it for the access and the business. The fifth in 15 minutes
   * locks the access; the twentieth in 24 hours pauses the business, until staff lift it when it
   * was paused already in the last 7 days. Each lock writes one audit warning (AC-SEC-004).
   */
  async afterUnknown(access: Access, now: Date = new Date()): Promise<void> {
    const [accessFailure, businessFailure] = await Promise.all([
      this.lockout.recordFailure(accessLockKey(access.accessId), now, ACCESS_LOCK_POLICY),
      this.lockout.recordFailure(businessPauseKey(access.businessId), now, BUSINESS_PAUSE_POLICY),
    ]);
    if (accessFailure.justLocked) {
      await this.warn("access_locked", access, {
        until: accessFailure.until?.toISOString() ?? null,
      });
    }
    if (businessFailure.justLocked) {
      const since = new Date(now.getTime() - SECOND_PAUSE_DAYS * 24 * 60 * 60 * 1000);
      const [earlier] = await this.handle.db
        .select({ id: auditWarning.id })
        .from(auditWarning)
        .where(
          and(
            eq(auditWarning.rule, "business_paused"),
            eq(auditWarning.businessId, access.businessId),
            gt(auditWarning.createdAt, since),
          ),
        )
        .limit(1);
      if (earlier) await this.lockout.lockUntilStaff(businessPauseKey(access.businessId), now);
      await this.warn("business_paused", access, {
        until: earlier ? null : (businessFailure.until?.toISOString() ?? null),
        untilStaff: Boolean(earlier),
      });
    }
  }

  private async warn(rule: AuditWarningRule, access: Access, detail: Record<string, unknown>) {
    await this.handle.db.insert(auditWarning).values({
      rule,
      businessId: access.businessId,
      businessAccessId: access.accessId,
      detail,
    });
  }

  /**
   * 60 purchase and redemption writes per access in 10 minutes (SEC-24), and as many invoice photo
   * links in a count of their own: a kept purchase asks for a new link on each retry, so the links
   * never use up the writes.
   */
  async consumeWrite(
    access: Pick<Access, "accessId">,
    kind: "write" | "photo" = "write",
  ): Promise<void> {
    const rate = await this.rateLimit.consume(
      `provider:${kind}:${access.accessId}`,
      PROVIDER_WRITES_PER_ACCESS,
      PROVIDER_WRITES_WINDOW_SECONDS,
    );
    if (!rate.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: rate.retryAfterSeconds,
        details: { retryAfterSeconds: rate.retryAfterSeconds },
      });
    }
  }
}
