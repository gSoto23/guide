import { randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { BookingChannel, GuestSession, StayExchangeResponse } from "@guidesk/contracts";
import {
  calendarFeed,
  guide,
  guideLink,
  guideSession,
  property,
  stay,
  stayLink,
  workspace,
  type GuideSessionOrigin,
} from "@guidesk/db";
import {
  benefitsUntil,
  codeEndsAt,
  EXAMPLE_STAY,
  handoffChannelOf,
  endedBy,
  isStayToken,
  lockState,
  STAY_LINK_DEVICE_LIMIT,
  type LockContext,
} from "@guidesk/domain";
import { isUniqueViolation } from "../common/db-errors.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import {
  GuestContext,
  readCookie,
  sha256Hex,
  unavailable,
  type GuestTarget,
} from "./guest-context.js";
import { hashToken, StayLinkSecrets } from "./stay-link-secrets.js";

/**
 * Exchanges per network address per hour (research R17), for stay tokens and TV tickets each in its
 * own bucket (spec 040 FR-I05): a group of 10 on the house's Wi-Fi, each with the Airbnb app and a
 * browser, must fit. Neither secret can be guessed, so a higher count exposes nothing.
 */
const EXCHANGES_PER_HOUR = 60;
const EXCHANGE_BUCKETS = { token: "guest-exchange", tv: "guest-tv-ticket" } as const;
const LAST_SEEN_EVERY_MS = 5 * 60 * 1000;
/** Spec 039: how long a device session on the public example stay lasts, cookie and row. */
const EXAMPLE_SESSION_MS = EXAMPLE_STAY.sessionHours * 3_600_000;

/**
 * The last day this device's Benefits work, or null (founder 2026-12-27, ADR-0017): to 30 days
 * after checkout. The public example stay keeps its own limits: its Benefits close with its guide.
 */
function benefitsUntilOf(context: LockContext, publicExample: boolean, now: Date): string | null {
  if (publicExample) {
    const state = lockState(context, now).state;
    if (state !== "before" && state !== "inside") return null;
  }
  return benefitsUntil(context, now);
}

/** Whether a device session on this stay is too old to use (the public example stay's 24 hours). */
function expiredExample(stayRow: Pick<typeof stay.$inferSelect, "publicExample">, createdAt: Date) {
  return stayRow.publicExample && Date.now() - createdAt.getTime() >= EXAMPLE_SESSION_MS;
}

/** A stay link ready to open a session: from its token (`/s/`) or from a reservation (spec 040). */
export interface SessionLink {
  linkId: string;
  linkStatus: "active" | "revoked" | "replaced";
  workspaceId: string;
  propertyId: string;
  stay: typeof stay.$inferSelect;
  timeZone: string | null;
  checkInTime: string | null;
  checkoutTime: string | null;
  publicId: string;
}

export interface GuestDevice {
  sessionId: string;
  stayLinkId: string;
  stayId: string;
  /** Spec 044 FR-C05: the route that opened the session; null when unknown (opened before 044). */
  openedBy: GuideSessionOrigin | null;
  /** Spec 039: the session is on the stage's public example stay. */
  publicExample: boolean;
  verified: boolean;
  lockedUntil: Date | null;
  context: LockContext;
}

/**
 * Guest device sessions (feature 004 research R5, R6, SEC-02): a stay token is exchanged once
 * per device for a host-only, HttpOnly cookie; only the cookie's hash is stored. Whether the
 * device may see codes is computed on every request from the stay, so revocation, cancellation,
 * date changes, and the end of the window apply at once.
 */
@Injectable()
export class GuestSessions {
  constructor(
    private readonly context: GuestContext,
    private readonly rateLimit: RateLimitService,
    private readonly secrets: StayLinkSecrets,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  get cookieName(): string {
    return this.config.GUIDE_URL.startsWith("https://") ? "__Host-guidesk_guest" : "guidesk_guest";
  }

  private cookie(value: string, maxAgeSeconds: number): string {
    const secure = this.config.GUIDE_URL.startsWith("https://");
    return [
      `${this.cookieName}=${value}`,
      "Path=/",
      `Max-Age=${Math.max(60, Math.floor(maxAgeSeconds))}`,
      "HttpOnly",
      "SameSite=Lax",
      ...(secure ? ["Secure"] : []),
    ].join("; ");
  }

  cookieValue(header: string | undefined): string | undefined {
    const value = readCookie(header, this.cookieName);
    return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
  }

  /** Exchanges a stay token for a device session (research R5). */
  async exchange(
    token: string,
    ipKey: string,
    cookieHeader: string | undefined,
  ): Promise<{ body: StayExchangeResponse; setCookie?: string }> {
    await this.countExchange("token", ipKey);
    if (!isStayToken(token)) throw unavailable();
    const db = this.context.db;
    const [row] = await db
      .select({
        linkId: stayLink.id,
        linkStatus: stayLink.status,
        workspaceId: stayLink.workspaceId,
        propertyId: stayLink.propertyId,
        stay,
        timeZone: property.timeZone,
        checkInTime: property.checkInTime,
        checkoutTime: property.checkoutTime,
        publicId: guideLink.publicId,
      })
      .from(stayLink)
      .innerJoin(stay, eq(stay.id, stayLink.stayId))
      .innerJoin(property, and(eq(property.id, stayLink.propertyId), eq(property.status, "active")))
      .innerJoin(
        workspace,
        and(eq(workspace.id, stayLink.workspaceId), eq(workspace.status, "active")),
      )
      .innerJoin(
        guide,
        and(
          eq(guide.propertyId, stayLink.propertyId),
          eq(guide.status, "published"),
          sql`${guide.publishedVersionId} IS NOT NULL`,
        ),
      )
      .innerJoin(
        guideLink,
        and(eq(guideLink.propertyId, stayLink.propertyId), eq(guideLink.status, "active")),
      )
      .where(eq(stayLink.tokenHash, hashToken(token)))
      .limit(1);
    if (!row) throw unavailable();
    return this.open(row, cookieHeader, ipKey, "stay_link");
  }

  /** One exchange of this address: a stay link's token, or a TV QR's ticket (spec 040 FR-I05). */
  async countExchange(kind: keyof typeof EXCHANGE_BUCKETS, ipKey: string): Promise<void> {
    const limit = await this.rateLimit.consume(
      `${EXCHANGE_BUCKETS[kind]}:ip:${ipKey}`,
      EXCHANGES_PER_HOUR,
      3600,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
  }

  /**
   * The stay's active link, or a new one with no actor when it never had one; null when the host
   * revoked it (FR-H02). The host sees it in Compartir once a device opens it. Shared by the
   * reservation path and the TV's QR (FR-I05).
   */
  async linkFor(
    target: Pick<GuestTarget, "workspaceId" | "propertyId" | "requireConfirmationCode">,
    stayId: string,
  ): Promise<string | null> {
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
        .where(
          and(
            eq(stayLink.workspaceId, target.workspaceId),
            eq(stayLink.stayId, stayId),
            eq(stayLink.status, "active"),
          ),
        )
        .limit(1);
      return raced?.id ?? null;
    }
  }

  /**
   * Starts a device session on a stay link, or reuses this device's (research R5): the same cookie,
   * device limit, window and «ended» notice for a stay link, a reservation (spec 040 FR-H02) and the
   * TV's QR (FR-I05). After the stay window closes, the link still opens a session for Benefits only
   * until 30 days after checkout (founder 2026-12-27), and the cookie lasts that long. The public
   * example stay (spec 039, the auditor's condition 1) has no device limit: each new session costs
   * one of its network address's hourly allowance instead, and lasts 24 hours.
   */
  async open(
    row: SessionLink,
    cookieHeader: string | undefined,
    ipKey: string,
    openedBy: GuideSessionOrigin,
  ): Promise<{ body: StayExchangeResponse; setCookie?: string }> {
    const db = this.context.db;
    const guideUrl = `/g/${row.publicId}`;
    const context: LockContext = {
      link: { status: row.linkStatus },
      stay: row.stay,
      property: {
        timeZone: row.timeZone ?? "UTC",
        checkInTime: row.checkInTime,
        checkoutTime: row.checkoutTime,
      },
    };
    const now = new Date();
    const state = lockState(context, now);
    const example = row.stay.publicExample;
    if (state.state === "ended" && benefitsUntilOf(context, example, now) === null) {
      const notice = endedBy(context, now) === "stay" ? "ended" : "inactive";
      return { body: { guideUrl, notice } };
    }
    // Non-example cookies last until Benefits end; the guide's own routes check the stay window.
    const closesAt = example
      ? state.window!.closesAt
      : codeEndsAt(row.stay.checkoutDate, context.property.timeZone);
    const untilClose = closesAt.getTime() - now.getTime();
    const maxAge = (example ? Math.min(untilClose, EXAMPLE_SESSION_MS) : untilClose) / 1000;
    const existing = this.cookieValue(cookieHeader);
    if (existing) {
      const [reused] = await db
        .select({ id: guideSession.id, openedBy: guideSession.openedBy })
        .from(guideSession)
        .where(
          and(
            eq(guideSession.cookieHash, sha256Hex(existing)),
            eq(guideSession.stayLinkId, row.linkId),
            ...(example
              ? [gt(guideSession.createdAt, new Date(Date.now() - EXAMPLE_SESSION_MS))]
              : []),
          ),
        )
        .limit(1);
      // The same cookie again, with this window's age: a cookie set before 2026-12-27 ended with
      // the stay window. The example stay's cookie keeps its first 24 hours.
      if (reused) {
        // Spec 044 FR-C05: the stay link or `?r=` raises an unknown or TV origin to its own; the TV
        // never lowers one, so a session that came from the screen can share only after the
        // guest's link or code opened it on this device.
        if (openedBy !== "tv" && (reused.openedBy === null || reused.openedBy === "tv")) {
          await db.update(guideSession).set({ openedBy }).where(eq(guideSession.id, reused.id));
        }
        return example
          ? { body: { guideUrl, notice: null } }
          : { body: { guideUrl, notice: null }, setCookie: this.cookie(existing, maxAge) };
      }
    }
    if (example) {
      await this.countExampleDevice(ipKey);
    } else {
      const [devices] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(guideSession)
        .where(eq(guideSession.stayLinkId, row.linkId));
      if ((devices?.count ?? 0) >= STAY_LINK_DEVICE_LIMIT) {
        return { body: { guideUrl, notice: "device_limit" } };
      }
    }
    const value = randomBytes(32).toString("base64url");
    await db.insert(guideSession).values({
      workspaceId: row.workspaceId,
      propertyId: row.propertyId,
      stayLinkId: row.linkId,
      cookieHash: sha256Hex(value),
      openedBy,
    });
    // Feature 010 (research R4): the stay's first guide open, kept after links and sessions go.
    // Spec 044 FR-D03: a session that shows Benefits only (past the stay window) is not a guide open.
    if (state.state !== "ended") {
      await db
        .update(stay)
        .set({ guideOpenedAt: new Date() })
        .where(and(eq(stay.id, row.stay.id), isNull(stay.guideOpenedAt)));
    }
    return { body: { guideUrl, notice: null }, setCookie: this.cookie(value, maxAge) };
  }

  /**
   * Spec 039 (design D5 §3): one new device session on the public example stay from this network
   * address (an IPv6 address by its /64, hashed like every guest limit), at most 10 an hour.
   */
  private async countExampleDevice(ipKey: string): Promise<void> {
    const limit = await this.rateLimit.consume(
      `guide-example:ip:${ipKey}`,
      EXAMPLE_STAY.devicesPerNetworkHour,
      3600,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
  }

  /**
   * Spec 039 (the auditor's answer (b)): whether this request's guest cookie is a device session on
   * the public example stay, whose guest writes are refused but for a few.
   */
  async onExampleStay(cookieHeader: string | undefined): Promise<boolean> {
    const value = this.cookieValue(cookieHeader);
    if (!value) return false;
    const [row] = await this.context.db
      .select({ id: guideSession.id })
      .from(guideSession)
      .innerJoin(stayLink, eq(stayLink.id, guideSession.stayLinkId))
      .innerJoin(stay, eq(stay.id, stayLink.stayId))
      .where(and(eq(guideSession.cookieHash, sha256Hex(value)), eq(stay.publicExample, true)))
      .limit(1);
    return row !== undefined;
  }

  /**
   * The device's session when it may see the guide (spec 040 FR-H05): this house, its stay link
   * active and the stay's window not closed (2 hours after checkout). Decided from the session row
   * alone. This is the default gate: only the Benefits routes use `benefitsAccess` (ADR-0017).
   */
  async access(target: GuestTarget, cookieHeader: string | undefined): Promise<GuestDevice | null> {
    const device = await this.ungatedDevice(target, cookieHeader);
    if (!device) return null;
    const state = lockState(device.context, new Date()).state;
    return state === "before" || state === "inside" ? device : null;
  }

  /**
   * The device's session when it may use Benefits (founder 2026-12-27, ADR-0017): this house, its
   * stay link active, its stay active, and not past the end of the day 30 days after checkout. Only
   * the discounts, the code and its QR, points, purchases, missing-purchase reports and bookings at
   * businesses use it; every other guest route uses `access`.
   */
  async benefitsAccess(
    target: GuestTarget,
    cookieHeader: string | undefined,
  ): Promise<GuestDevice | null> {
    const device = await this.ungatedDevice(target, cookieHeader);
    if (!device) return null;
    return benefitsUntilOf(device.context, device.publicExample, new Date()) ? device : null;
  }

  /**
   * The device's session for this guide, or null (a session of another property counts as none),
   * whatever its windows. A route that names no gate takes `access` (ADR-0017); only callers that
   * check the window themselves use this one: reveals and verify (inside the stay), extras requests
   * (their own «ended»), and the session read. `guest-routes.test.ts` lists every route's gate.
   */
  async ungatedDevice(
    target: GuestTarget,
    cookieHeader: string | undefined,
  ): Promise<GuestDevice | null> {
    const value = this.cookieValue(cookieHeader);
    if (!value) return null;
    const [row] = await this.context.db
      .select({
        sessionId: guideSession.id,
        createdAt: guideSession.createdAt,
        lastSeenAt: guideSession.lastSeenAt,
        verifiedAt: guideSession.verifiedAt,
        openedBy: guideSession.openedBy,
        stayLinkId: stayLink.id,
        linkStatus: stayLink.status,
        lockedUntil: stayLink.lockedUntil,
        stay,
      })
      .from(guideSession)
      .innerJoin(stayLink, eq(stayLink.id, guideSession.stayLinkId))
      .innerJoin(stay, eq(stay.id, stayLink.stayId))
      .where(
        and(
          eq(guideSession.cookieHash, sha256Hex(value)),
          eq(guideSession.workspaceId, target.workspaceId),
          eq(guideSession.propertyId, target.propertyId),
        ),
      )
      .limit(1);
    // Spec 039: a session on the public example stay counts as none after its 24 hours.
    if (!row || expiredExample(row.stay, row.createdAt)) return null;
    if (Date.now() - row.lastSeenAt.getTime() > LAST_SEEN_EVERY_MS) {
      await this.context.db
        .update(guideSession)
        .set({ lastSeenAt: new Date() })
        .where(eq(guideSession.id, row.sessionId));
    }
    return {
      sessionId: row.sessionId,
      stayLinkId: row.stayLinkId,
      stayId: row.stay.id,
      openedBy: row.openedBy,
      publicExample: row.stay.publicExample,
      verified: row.verifiedAt !== null,
      lockedUntil: row.lockedUntil,
      context: {
        link: { status: row.linkStatus },
        stay: row.stay,
        property: {
          timeZone: target.timeZone,
          checkInTime: target.checkInTime,
          checkoutTime: target.checkoutTime,
        },
      },
    };
  }

  /** What the page script needs (contracts/http-api.md `GuestSession`); never guest data. */
  async session(publicId: string, cookieHeader: string | undefined): Promise<GuestSession> {
    const target = await this.context.byPublicId(publicId);
    const device = await this.ungatedDevice(target, cookieHeader);
    const now = new Date();
    const state = lockState(device?.context ?? null, now);
    const inactive =
      state.state === "ended" && device !== null && endedBy(device.context, now) === "link";
    const benefits = device ? benefitsUntilOf(device.context, device.publicExample, now) : null;
    const base: GuestSession = {
      state: state.state,
      ...(inactive ? { inactive: true as const } : {}),
      ...(benefits ? { benefitsUntil: benefits } : {}),
      codeRequired: target.requireConfirmationCode,
      verified: device?.verified ?? false,
      lockedUntil:
        device?.lockedUntil && device.lockedUntil > new Date()
          ? device.lockedUntil.toISOString()
          : null,
    };
    if (!device || !state.window || (state.state !== "before" && state.state !== "inside")) {
      // After the stay, Benefits only (ADR-0017): the house's zone for its days, no stay dates.
      return benefits ? { ...base, timeZone: target.timeZone } : base;
    }
    return {
      ...base,
      stay: {
        checkInDate: device.context.stay.checkInDate,
        checkoutDate: device.context.stay.checkoutDate,
        checkInTime: state.window.checkInTime,
        checkoutTime: state.window.checkoutTime,
      },
      opensAt: state.window.opensAt.toISOString(),
      closesAt: state.window.closesAt.toISOString(),
      timeZone: target.timeZone,
      channel: await this.channelOf(device.stayId),
    };
  }

  /** Spec 026 (R3): Airbnb, Booking.com or Vrbo from the stay's feed; anything else is direct. */
  private async channelOf(stayId: string): Promise<BookingChannel> {
    const [row] = await this.context.db
      .select({ channel: calendarFeed.channel })
      .from(stay)
      .leftJoin(calendarFeed, eq(calendarFeed.id, stay.calendarFeedId))
      .where(eq(stay.id, stayId))
      .limit(1);
    return handoffChannelOf(row?.channel);
  }
}
