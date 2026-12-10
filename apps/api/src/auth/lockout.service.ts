import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import { authLockout, type DbHandle } from "@guidesk/db";
import { DB_HANDLE } from "../database/database.module.js";

export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 15;
/** At most one lockout notice per key per hour, so locks can't be used to flood an inbox. */
const NOTICE_INTERVAL_SECONDS = 60 * 60;

/** `maxFailures` within `windowMinutes` lock the key for `lockMinutes`. */
export interface LockoutPolicy {
  maxFailures: number;
  windowMinutes: number;
  lockMinutes: number;
}

/** Sign-in and verification codes (AC-SEC-001). */
export const AUTH_LOCKOUT_POLICY: LockoutPolicy = {
  maxFailures: MAX_FAILURES,
  windowMinutes: LOCK_MINUTES,
  lockMinutes: LOCK_MINUTES,
};

export interface FailureResult {
  locked: boolean;
  /** True only on the failure that triggered the lock (send the notice once). */
  justLocked: boolean;
  /** The lock's end while locked; null when not locked or until staff lift it. */
  until: Date | null;
}

/** An active lock; `until` is null for a lock that waits for staff (spec 029 FR-014). */
export interface LockState {
  until: Date | null;
}

/** The stored end of a lock that waits for staff. */
const UNTIL_STAFF = sql`'infinity'::timestamptz`;
const untilColumn = sql`CASE WHEN auth_lockout.locked_until = ${UNTIL_STAFF} THEN NULL ELSE auth_lockout.locked_until END`;

const toDate = (value: string | Date | null | undefined) => (value ? new Date(value) : null);

/** Keys never contain raw emails (SEC-20). */
export function emailKey(email: string): string {
  return `email:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;
}

export function userKey(userId: string): string {
  return `user:${userId}`;
}

/**
 * 5 failures within 15 minutes lock the key for 15 minutes (AC-SEC-001, T059). Spec 029 passes
 * its own policies for provider accesses and businesses, and can lock a key until staff lift it.
 *
 * Counting is one atomic statement (security review T103): parallel failures can't lose
 * increments, and an active lock is never shortened or cleared by a later failure.
 */
@Injectable()
export class LockoutService {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async isLocked(key: string, now: Date = new Date()): Promise<boolean> {
    return (await this.lockState(key, now)) !== null;
  }

  /** The active lock on `key`, or null. Compared in SQL, so a lock until staff counts. */
  async lockState(key: string, now: Date = new Date()): Promise<LockState | null> {
    return (await this.lockStates([key], now)).get(key) ?? null;
  }

  /** The active locks among `keys`, in one query. */
  async lockStates(
    keys: readonly string[],
    now: Date = new Date(),
  ): Promise<Map<string, LockState>> {
    const result = await this.handle.db.execute<{ key: string; until: string | Date | null }>(sql`
      SELECT auth_lockout.key, ${untilColumn} AS until FROM auth_lockout AS auth_lockout
      WHERE auth_lockout.key IN (${sql.join(
        keys.map((key) => sql`${key}`),
        sql`, `,
      )}) AND auth_lockout.locked_until > ${now.toISOString()}::timestamptz
    `);
    return new Map(result.rows.map((row) => [row.key, { until: toDate(row.until) }]));
  }

  async recordFailure(
    key: string,
    now: Date = new Date(),
    policy: LockoutPolicy = AUTH_LOCKOUT_POLICY,
  ): Promise<FailureResult> {
    const at = now.toISOString();
    const window = sql`make_interval(mins => ${policy.windowMinutes})`;
    const lockFor = sql`make_interval(mins => ${policy.lockMinutes})`;
    const nowTs = sql`${at}::timestamptz`;
    const locked = sql`(auth_lockout.locked_until IS NOT NULL AND auth_lockout.locked_until > ${nowTs})`;
    const fresh = sql`(auth_lockout.window_started_at <= ${nowTs} - ${window} OR (auth_lockout.locked_until IS NOT NULL AND auth_lockout.locked_until <= ${nowTs}))`;
    const nextCount = sql`CASE WHEN ${locked} THEN auth_lockout.failure_count + 1 WHEN ${fresh} THEN 1 ELSE auth_lockout.failure_count + 1 END`;
    const result = await this.handle.db.execute<{
      failure_count: number;
      locked: boolean;
      until: string | Date | null;
    }>(sql`
      INSERT INTO auth_lockout AS auth_lockout (key, failure_count, window_started_at, locked_until)
      VALUES (
        ${key}, 1, ${nowTs},
        CASE WHEN 1 >= ${policy.maxFailures} THEN ${nowTs} + ${lockFor} ELSE NULL END
      )
      ON CONFLICT (key) DO UPDATE SET
        failure_count = ${nextCount},
        window_started_at = CASE
          WHEN ${locked} THEN auth_lockout.window_started_at
          WHEN ${fresh} THEN ${nowTs}
          ELSE auth_lockout.window_started_at
        END,
        locked_until = CASE
          WHEN ${locked} THEN auth_lockout.locked_until
          WHEN ${nextCount} >= ${policy.maxFailures} THEN ${nowTs} + ${lockFor}
          ELSE NULL
        END
      RETURNING failure_count,
        COALESCE(auth_lockout.locked_until > ${nowTs}, false) AS locked,
        ${untilColumn} AS until
    `);
    const row = result.rows[0];
    const isLocked = Boolean(row?.locked);
    // The count restarts at 1 after a lock expires, so it equals the limit exactly once per lock.
    return {
      locked: isLocked,
      justLocked: isLocked && Number(row?.failure_count) === policy.maxFailures,
      until: isLocked ? toDate(row?.until) : null,
    };
  }

  /** Locks `key` until staff lift it with `reset` (spec 029: a second business pause in 7 days). */
  async lockUntilStaff(key: string, now: Date = new Date()): Promise<void> {
    await this.handle.db.execute(sql`
      INSERT INTO auth_lockout AS auth_lockout (key, failure_count, window_started_at, locked_until)
      VALUES (${key}, 0, ${now.toISOString()}::timestamptz, ${UNTIL_STAFF})
      ON CONFLICT (key) DO UPDATE SET locked_until = ${UNTIL_STAFF}
    `);
  }

  /** True when a lockout notice may be sent now (at most one per key per hour). */
  async claimNotice(key: string, now: Date = new Date()): Promise<boolean> {
    const at = now.toISOString();
    const result = await this.handle.db.execute(sql`
      UPDATE auth_lockout SET notified_at = ${at}::timestamptz
      WHERE key = ${key}
        AND (notified_at IS NULL OR notified_at <= ${at}::timestamptz - make_interval(secs => ${NOTICE_INTERVAL_SECONDS}))
      RETURNING key
    `);
    return result.rows.length > 0;
  }

  async reset(key: string): Promise<void> {
    await this.handle.db.delete(authLockout).where(eq(authLockout.key, key));
  }
}
