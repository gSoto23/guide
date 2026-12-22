import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { ReservationExchangeResponse } from "@guidesk/contracts";
import { calendarFeed, stay, stayLink } from "@guidesk/db";
import {
  airbnbReference,
  JOB_QUEUES,
  REFRESH_NOW_INTERVAL_MS,
  REFRESH_NOW_PRIORITY,
  stayWindow,
  type CalendarRefreshJob,
} from "@guidesk/domain";
import { isUniqueViolation } from "../common/db-errors.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { GuestContext, type GuestTarget } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";
import { StayLinkSecrets } from "./stay-link-secrets.js";

/**
 * Reservation lookups per network address per hour (spec 040 FR-H04), in their own bucket so a
 * family on one Wi-Fi isn't blocked by the stay link exchange's 20.
 */
const LOOKUPS_PER_HOUR = 30;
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
    private readonly secrets: StayLinkSecrets,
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
    const linkId = await this.linkOf(target, found.id);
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
    );
    return {
      body: { result: "open", ...opened.body },
      ...(opened.setCookie ? { setCookie: opened.setCookie } : {}),
    };
  }

  /**
   * This house's stay with that reference whose window hasn't closed: active, not a duplicate and
   * not a possible block; with several, the earliest check-in (FR-H02).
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
    return (
      rows
        .filter((row) => stayWindow(row, property).closesAt.getTime() > now)
        .sort(
          (a, b) => a.checkInDate.localeCompare(b.checkInDate) || a.id.localeCompare(b.id),
        )[0] ?? null
    );
  }

  /**
   * The stay's active link, or a new one with no actor when it never had one; null when the host
   * revoked it (FR-H02). The host sees it in Compartir once a device opens it.
   */
  private async linkOf(target: GuestTarget, stayId: string): Promise<string | null> {
    const db = this.context.db;
    const links = await db
      .select({ id: stayLink.id, status: stayLink.status })
      .from(stayLink)
      .where(and(eq(stayLink.workspaceId, target.workspaceId), eq(stayLink.stayId, stayId)))
      .orderBy(desc(stayLink.createdAt));
    const active = links.find((link) => link.status === "active");
    if (active) return active.id;
    if (links.length > 0) return null;
    const id = randomUUID();
    const secrets = await this.secrets.create(
      target.workspaceId,
      id,
      target.requireConfirmationCode,
    );
    try {
      await db.insert(stayLink).values({
        id,
        workspaceId: target.workspaceId,
        propertyId: target.propertyId,
        stayId,
        tokenHash: secrets.tokenHash,
        tokenCiphertext: secrets.tokenCiphertext,
        confirmationCiphertext: secrets.confirmationCiphertext,
        dataKeyId: secrets.dataKeyId,
      });
      return id;
    } catch (error) {
      // Another device or the host created it a moment ago: use that one.
      if (!isUniqueViolation(error)) throw error;
      const [raced] = await db
        .select({ id: stayLink.id })
        .from(stayLink)
        .where(and(eq(stayLink.stayId, stayId), eq(stayLink.status, "active")))
        .limit(1);
      return raced?.id ?? null;
    }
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
