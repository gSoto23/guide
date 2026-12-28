import { Injectable } from "@nestjs/common";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { ReservationExchangeResponse } from "@guidesk/contracts";
import { calendarFeed, stay } from "@guidesk/db";
import {
  airbnbReference,
  codeEndsAt,
  JOB_QUEUES,
  REFRESH_NOW_INTERVAL_MS,
  REFRESH_NOW_PRIORITY,
  stayWindow,
  type CalendarRefreshJob,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { GuestContext, type GuestTarget } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";

/**
 * Reservation lookups per network address per hour (spec 040 FR-H04), in their own bucket. A phone
 * waiting for the calendar uses up to 5 (the first try and 4 retries), so 10 phones on the house's
 * Wi-Fi fit; with 36^8 codes per house, 60 an hour still can't find one by guessing.
 */
const LOOKUPS_PER_HOUR = 60;
/** Calendar refreshes that guests' lookups may queue per house per day (FR-H03). */
const GUEST_REFRESHES_PER_DAY = 6;

/**
 * The house link with Airbnb's confirmation code (spec 040 Part H, design D2): a stay of this house
 * with that reference opens a session exactly as its stay link would. The code is used for the
 * lookup only: it never goes into a job, a rate-limit key, a security event or a log.
 */
@Injectable()
export class GuestReservations {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly rateLimit: RateLimitService,
    private readonly jobs: JobQueueService,
  ) {}

  async exchange(
    publicId: string,
    reference: string,
    ipKey: string,
    cookieHeader: string | undefined,
  ): Promise<{ body: ReservationExchangeResponse; setCookie?: string }> {
    const limit = await this.rateLimit.consume(
      `guest-reservation:ip:${ipKey}`,
      LOOKUPS_PER_HOUR,
      3600,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    const target = await this.context.byPublicId(publicId);
    const code = airbnbReference(reference);
    if (!code) return { body: { result: "invalid" } };
    const found = await this.stayOf(target, code);
    if (!found) {
      // FR-H03: the same answer and the same work for another house's code, a code that doesn't
      // exist and a house without an Airbnb calendar.
      await this.queueRefresh(target);
      return { body: { result: "waiting" } };
    }
    const linkId = await this.sessions.linkFor(target, found.id);
    if (!linkId) return { body: { result: "invalid" } };
    const opened = await this.sessions.open(
      {
        linkId,
        linkStatus: "active",
        workspaceId: target.workspaceId,
        propertyId: target.propertyId,
        stay: found,
        timeZone: target.timeZone,
        checkInTime: target.checkInTime,
        checkoutTime: target.checkoutTime,
        publicId: target.publicId,
      },
      cookieHeader,
      ipKey,
      "reservation",
    );
    return {
      body: { result: "open", ...opened.body },
      ...(opened.setCookie ? { setCookie: opened.setCookie } : {}),
    };
  }

  /**
   * This house's stay with that reference whose Benefits haven't ended: active, not a duplicate and
   * not a possible block; with several, the earliest check-in (FR-H02). After the stay window
   * closes, the session it opens is for Benefits only (`GuestSessions.open`).
   */
  private async stayOf(target: GuestTarget, code: string) {
    const rows = await this.context.db
      .select()
      .from(stay)
      .where(
        and(
          eq(stay.workspaceId, target.workspaceId),
          eq(stay.propertyId, target.propertyId),
          eq(stay.bookingReference, code),
          eq(stay.status, "active"),
          eq(stay.mayBeBlock, false),
          isNull(stay.duplicateOfId),
        ),
      );
    const now = Date.now();
    const property = {
      timeZone: target.timeZone,
      checkInTime: target.checkInTime,
      checkoutTime: target.checkoutTime,
    };
    // The link opens until Benefits end, 30 days after checkout (ADR-0017); the public example
    // stay keeps its own window.
    const closesAt = (row: typeof stay.$inferSelect) =>
      row.publicExample
        ? stayWindow(row, property).closesAt
        : codeEndsAt(row.checkoutDate, property.timeZone);
    return (
      rows
        .filter((row) => closesAt(row).getTime() > now)
        .sort(
          (a, b) => a.checkInDate.localeCompare(b.checkInDate) || a.id.localeCompare(b.id),
        )[0] ?? null
    );
  }

  /**
   * Queues a refresh of the house's Airbnb calendars through the host's «Actualizar» path: priority
   * 10 and the same 5-minute gate per house, shared with the host; at most 6 a day per house. The
   * job carries only the calendar's ids.
   */
  private async queueRefresh(target: GuestTarget): Promise<void> {
    const db = this.context.db;
    const now = new Date();
    const [recent] = await db
      .select({ last: sql<Date | null>`max(${calendarFeed.manualRefreshAt})` })
      .from(calendarFeed)
      .where(
        and(
          eq(calendarFeed.propertyId, target.propertyId),
          gt(calendarFeed.manualRefreshAt, new Date(now.getTime() - REFRESH_NOW_INTERVAL_MS)),
        ),
      );
    if (recent?.last) return;
    const quota = await this.rateLimit.consume(
      `guest-refresh:property:${target.propertyId}`,
      GUEST_REFRESHES_PER_DAY,
      86_400,
    );
    if (!quota.allowed) return;
    const feeds = await db
      .update(calendarFeed)
      .set({ manualRefreshAt: now })
      .where(
        and(
          eq(calendarFeed.workspaceId, target.workspaceId),
          eq(calendarFeed.propertyId, target.propertyId),
          eq(calendarFeed.channel, "airbnb"),
        ),
      )
      .returning({ id: calendarFeed.id });
    for (const feed of feeds) {
      await this.jobs.sendNow(
        JOB_QUEUES.calendarRefresh,
        { feedId: feed.id, workspaceId: target.workspaceId } satisfies CalendarRefreshJob,
        { priority: REFRESH_NOW_PRIORITY, singletonKey: `feed:${feed.id}`, startAfter: 2 },
      );
    }
  }
}
