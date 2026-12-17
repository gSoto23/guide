import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, ne, type SQL } from "drizzle-orm";
import type { OpenSessions } from "@guidesk/contracts";
import { deviceParts, labelParts } from "@guidesk/domain";
import { session, type DbHandle } from "@guidesk/db";
import { ABSOLUTE_SESSION_MS } from "../auth/auth-events.js";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { SecurityLogService } from "../security-log/security-log.service.js";

const MAX_SESSIONS = 100;

/** The session that asks, as the session guard read it. */
interface Caller {
  user: { id: string };
  session: { id: string };
}

/**
 * «Sesiones abiertas» (spec 001 FR-013, spec 038 FR-050 to FR-052). The system handle (T-02):
 * sessions belong to a person, not to a workspace, so no workspace context can read them; every
 * query is held to the caller's own user.
 */
@Injectable()
export class SessionsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly securityLog: SecurityLogService,
  ) {}

  /** This session first, then the most recently active. */
  async list(caller: Caller): Promise<OpenSessions> {
    const rows = await this.handle.db
      .select({
        id: session.id,
        userAgent: session.userAgent,
        deviceLabel: session.deviceLabel,
        approxLocation: session.approxLocation,
        updatedAt: session.updatedAt,
      })
      .from(session)
      .where(openOf(caller))
      .orderBy(desc(eq(session.id, caller.session.id)), desc(session.updatedAt), session.id)
      .limit(MAX_SESSIONS);
    return {
      sessions: rows.map((row) => ({
        id: row.id,
        current: row.id === caller.session.id,
        ...(row.userAgent ? deviceParts(row.userAgent) : labelParts(row.deviceLabel)),
        approxLocation: row.approxLocation,
        lastActiveAt: row.updatedAt.toISOString(),
      })),
    };
  }

  /** Ends one session; an unknown, closed or someone else's id is the same 404. */
  async close(caller: Caller, sessionId: string): Promise<void> {
    if (sessionId === caller.session.id) {
      throw new ApiProblem(409, "conflict", "Sign out to close this session.");
    }
    const closed = await this.handle.db
      .delete(session)
      .where(and(openOf(caller), eq(session.id, sessionId)))
      .returning({ id: session.id });
    if (closed.length === 0) throw new ApiProblem(404, "not_found");
    await this.record(caller, "session.revoked");
  }

  async closeOthers(caller: Caller): Promise<void> {
    const closed = await this.handle.db
      .delete(session)
      .where(and(eq(session.userId, caller.user.id), ne(session.id, caller.session.id)))
      .returning({ id: session.id });
    if (closed.length > 0) await this.record(caller, "sessions.revoked_all");
  }

  private record(caller: Caller, type: "session.revoked" | "sessions.revoked_all"): Promise<void> {
    return this.securityLog.record({ type, outcome: "success", actorUserId: caller.user.id });
  }
}

/** The caller's own sessions that still work: neither 7 days idle nor 30 days from the sign-in. */
function openOf(caller: Caller): SQL | undefined {
  const now = Date.now();
  return and(
    eq(session.userId, caller.user.id),
    gt(session.expiresAt, new Date(now)),
    gt(session.createdAt, new Date(now - ABSOLUTE_SESSION_MS)),
  );
}
