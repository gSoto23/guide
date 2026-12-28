import { hkdfSync, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gte, isNull, lt, lte, sql, type SQL } from "drizzle-orm";
import type { StayExchangeResponse, TvPairResponse, TvView } from "@guidesk/contracts";
import {
  guide,
  guideLink,
  mediaObject,
  property,
  stay,
  stayLink,
  tvScreen,
  tvScreenDevice,
  workspace,
} from "@guidesk/db";
import {
  normalizeTvLink,
  TV_LAST_SEEN_EVERY_MINUTES,
  TV_SCREEN_LIMIT,
  TV_TICKET_MINUTES,
  TV_UNKNOWN_LINKS_PER_HOUR,
  TV_VIEWS_PER_HOUR,
  tvStay,
} from "@guidesk/domain";
import { readTvTicket, tvTicket } from "@guidesk/domain/tv-ticket";
import type { MediaStoragePort } from "@guidesk/integrations";
import { qrData } from "../benefits/qr.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { GuestContext, readCookie, sha256Hex, unavailable } from "./guest-context.js";
import { zoneOf } from "./guest-guide.builder.js";
import { GuestSessions } from "./sessions.service.js";
import { tvImage } from "./tv-image.js";
import { hashTvLink } from "../share/tv-link-secrets.js";

/** HKDF info for the QR ticket key (FR-I05); changing it voids every QR on every TV. */
const TICKET_KEY_INFO = "guidesk tv ticket v1";
/** The paired browser's cookie lives 400 days, the most browsers keep one (FR-I02). */
const COOKIE_DAYS = 400;
/** The picture is kept per screen for up to a minute (FR-I07). */
const IMAGE_KEEP_MS = 60_000;
const IMAGE_KEEP_MAX = 200;

type TvKind = "page" | "image";

interface TvRow {
  screenId: string;
  workspaceId: string;
  propertyId: string;
  pairingOpenUntil: Date | null;
  propertyName: string;
  timeZone: string;
  checkInTime: string | null;
  checkoutTime: string | null;
  requireConfirmationCode: boolean | null;
  coverMediaId: string | null;
  coverAlt: string | null;
  districtCode: string | null;
  city: string | null;
  region: string | null;
  guideStatus: string | null;
  publishedVersionId: string | null;
  publicId: string | null;
}

interface TvDevice {
  id: string;
  kind: TvKind;
  lastSeenAt: Date;
}

const published = (row: TvRow) =>
  row.guideStatus === "published" && row.publishedVersionId !== null && row.publicId !== null;

/**
 * The house's TV (spec 040 Part I, design D3): its page and picture, pairing, and the QR's ticket.
 * Runs in the system context: the link is looked up by its hash only, a paired browser by its
 * cookie's hash only, and nothing here names a guest or a stay's dates.
 */
@Injectable()
export class GuestTv {
  private readonly ticketKey: Buffer;
  private readonly images = new Map<string, { until: number; png: Buffer }>();

  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly rateLimit: RateLimitService,
    private readonly securityLog: SecurityLogService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {
    this.ticketKey = Buffer.from(
      hkdfSync("sha256", config.BETTER_AUTH_SECRET, Buffer.alloc(0), TICKET_KEY_INFO, 32),
    );
  }

  private get secure(): boolean {
    return this.config.GUIDE_URL.startsWith("https://");
  }

  get cookieName(): string {
    return this.secure ? "__Host-guidesk_tv" : "guidesk_tv";
  }

  private cookie(value: string): string {
    return [
      `${this.cookieName}=${value}`,
      "Path=/",
      `Max-Age=${COOKIE_DAYS * 86_400}`,
      "HttpOnly",
      "SameSite=Strict",
      ...(this.secure ? ["Secure"] : []),
    ].join("; ");
  }

  private static limited(retryAfterSeconds: number): ApiProblem {
    return new ApiProblem(429, "rate_limited", undefined, { retryAfterSeconds });
  }

  /**
   * The link's house, within the limits (FR-I08): an address that tried 20 unknown links this hour
   * is refused before any lookup, so a lucky guess after that opens nothing; a known link counts in
   * its own 600.
   */
  private async find(link: string, ipKey: string): Promise<TvRow> {
    const unknownKey = `guest-tv-unknown:ip:${ipKey}`;
    const tried = await this.rateLimit.peek(unknownKey, TV_UNKNOWN_LINKS_PER_HOUR, 3600);
    if (!tried.allowed) throw GuestTv.limited(tried.retryAfterSeconds);
    const normal = normalizeTvLink(link);
    const row = normal ? await this.lookup(eq(tvScreen.tokenHash, hashTvLink(normal))) : null;
    if (!row) {
      await this.rateLimit.consume(unknownKey, TV_UNKNOWN_LINKS_PER_HOUR, 3600);
      throw unavailable();
    }
    const views = await this.rateLimit.consume(`guest-tv:ip:${ipKey}`, TV_VIEWS_PER_HOUR, 3600);
    if (!views.allowed) throw GuestTv.limited(views.retryAfterSeconds);
    return row;
  }

  /** An active link's house: active, in an active workspace. */
  private async lookup(where: SQL): Promise<TvRow | null> {
    const [row] = await this.context.db
      .select({
        screenId: tvScreen.id,
        workspaceId: tvScreen.workspaceId,
        propertyId: tvScreen.propertyId,
        pairingOpenUntil: tvScreen.pairingOpenUntil,
        propertyName: property.name,
        timeZone: property.timeZone,
        checkInTime: property.checkInTime,
        checkoutTime: property.checkoutTime,
        requireConfirmationCode: guide.requireConfirmationCode,
        coverMediaId: property.coverMediaId,
        coverAlt: property.coverAlt,
        districtCode: property.districtCode,
        city: property.city,
        region: property.region,
        guideStatus: guide.status,
        publishedVersionId: guide.publishedVersionId,
        publicId: guideLink.publicId,
      })
      .from(tvScreen)
      .innerJoin(
        property,
        and(
          eq(property.id, tvScreen.propertyId),
          eq(property.workspaceId, tvScreen.workspaceId),
          eq(property.status, "active"),
        ),
      )
      .innerJoin(
        workspace,
        and(eq(workspace.id, tvScreen.workspaceId), eq(workspace.status, "active")),
      )
      .leftJoin(guide, eq(guide.propertyId, tvScreen.propertyId))
      .leftJoin(
        guideLink,
        and(eq(guideLink.propertyId, tvScreen.propertyId), eq(guideLink.status, "active")),
      )
      .where(and(where, eq(tvScreen.status, "active")))
      .limit(1);
    return row ? { ...row, timeZone: row.timeZone ?? "UTC" } : null;
  }

  /** This browser's screen on the link, when it is paired and not removed. */
  private async deviceOf(row: TvRow, cookieHeader: string | undefined): Promise<TvDevice | null> {
    const value = readCookie(cookieHeader, this.cookieName);
    if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
    const [device] = await this.context.db
      .select({
        id: tvScreenDevice.id,
        kind: tvScreenDevice.kind,
        lastSeenAt: tvScreenDevice.lastSeenAt,
      })
      .from(tvScreenDevice)
      .where(
        and(
          eq(tvScreenDevice.cookieHash, sha256Hex(value)),
          eq(tvScreenDevice.tvScreenId, row.screenId),
          isNull(tvScreenDevice.removedAt),
        ),
      )
      .limit(1);
    return device ?? null;
  }

  /** «Visto por última vez»: the time only, written at most every 10 minutes (FR-I09). */
  private async seen(device: TvDevice, now: Date): Promise<void> {
    const due = new Date(now.getTime() - TV_LAST_SEEN_EVERY_MINUTES * 60_000);
    if (device.lastSeenAt > due) return;
    await this.context.db
      .update(tvScreenDevice)
      .set({ lastSeenAt: now })
      .where(and(eq(tvScreenDevice.id, device.id), lt(tvScreenDevice.lastSeenAt, due)));
  }

  private async counts(screenId: string, db = this.context.db) {
    const [row] = await db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`(count(*) FILTER (WHERE ${tvScreenDevice.removedAt} IS NULL))::int`,
      })
      .from(tvScreenDevice)
      .where(eq(tvScreenDevice.tvScreenId, screenId));
    return { total: row?.total ?? 0, active: row?.active ?? 0 };
  }

  /** What an unpaired browser may do now (C2): a link never paired pairs its first TV freely. */
  private async pairState(row: TvRow, now: Date): Promise<TvView["screen"]> {
    const { total, active } = await this.counts(row.screenId);
    if (active >= TV_SCREEN_LIMIT) return "full";
    if (total === 0) return "pair";
    return row.pairingOpenUntil && row.pairingOpenUntil > now ? "pair" : "closed";
  }

  /**
   * Pairs this browser (FR-I02 to FR-I04): with the link's row locked, at most 5 active screens,
   * and the window unless the link was never paired; an image always needs the window. Any
   * pairing closes the window, so each window pairs one screen.
   */
  private async pairScreen(
    row: TvRow,
    kind: TvKind,
  ): Promise<{ screen: TvPairResponse["screen"]; device?: TvDevice; setCookie?: string }> {
    const value = randomBytes(32).toString("base64url");
    const outcome = await this.context.db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ status: tvScreen.status, pairingOpenUntil: tvScreen.pairingOpenUntil })
        .from(tvScreen)
        .where(eq(tvScreen.id, row.screenId))
        .for("update");
      if (locked?.status !== "active") return { screen: "closed" as const };
      const now = new Date();
      const { total, active } = await this.counts(row.screenId, tx);
      if (active >= TV_SCREEN_LIMIT) return { screen: "full" as const };
      const open = Boolean(locked.pairingOpenUntil && locked.pairingOpenUntil > now);
      const needsWindow = kind === "image" || total > 0;
      if (needsWindow && !open) return { screen: "closed" as const };
      const [created] = await tx
        .insert(tvScreenDevice)
        .values({
          workspaceId: row.workspaceId,
          propertyId: row.propertyId,
          tvScreenId: row.screenId,
          kind,
          cookieHash: sha256Hex(value),
          pairedAt: now,
          lastSeenAt: now,
        })
        .returning({ id: tvScreenDevice.id, lastSeenAt: tvScreenDevice.lastSeenAt });
      if (locked.pairingOpenUntil) {
        await tx
          .update(tvScreen)
          .set({ pairingOpenUntil: null })
          .where(eq(tvScreen.id, row.screenId));
      }
      return { screen: "paired" as const, device: { ...created!, kind }, window: needsWindow };
    });
    if (outcome.screen !== "paired") return { screen: outcome.screen };
    await this.securityLog.record({
      type: "guide.tv_screen_paired",
      outcome: "success",
      workspaceId: row.workspaceId,
      targetType: "property",
      targetId: row.propertyId,
      metadata: { propertyId: row.propertyId, kind, window: outcome.window },
    });
    return { screen: "paired", device: outcome.device, setCookie: this.cookie(value) };
  }

  /**
   * The stay the TV shows now (FR-I06): from its check-in time to its checkout time in the house's
   * time zone, active, not a possible block or a duplicate, its link not revoked; the arriving
   * stay when two overlap.
   */
  private async stayNow(row: TvRow, now: Date) {
    if (!published(row)) return null;
    const day = 86_400_000;
    const from = new Date(now.getTime() - 2 * day).toISOString().slice(0, 10);
    const to = new Date(now.getTime() + 2 * day).toISOString().slice(0, 10);
    const stays = await this.context.db
      .select()
      .from(stay)
      .where(
        and(
          eq(stay.workspaceId, row.workspaceId),
          eq(stay.propertyId, row.propertyId),
          eq(stay.status, "active"),
          eq(stay.mayBeBlock, false),
          isNull(stay.duplicateOfId),
          lte(stay.checkInDate, to),
          gte(stay.checkoutDate, from),
        ),
      );
    const current = tvStay(stays, row, now);
    if (!current) return null;
    const links = await this.context.db
      .select({ status: stayLink.status })
      .from(stayLink)
      .where(and(eq(stayLink.workspaceId, row.workspaceId), eq(stayLink.stayId, current.id)));
    const revoked = links.length > 0 && !links.some((link) => link.status === "active");
    return revoked ? null : current;
  }

  private ticketUrl(device: TvDevice, stayId: string, now: Date): string {
    const ticket = tvTicket(
      {
        screenId: device.id,
        stayId,
        expiresAt: new Date(now.getTime() + TV_TICKET_MINUTES * 60_000),
      },
      this.ticketKey,
    );
    return `${this.config.GUIDE_URL.replace(/\/$/, "")}/t/${ticket}`;
  }

  /** The cover's processed large variant: its key, for the picture or a signed address. */
  private async coverOf(row: TvRow) {
    if (!row.coverMediaId) return null;
    const [media] = await this.context.db
      .select({ variants: mediaObject.variants })
      .from(mediaObject)
      .where(
        and(
          eq(mediaObject.id, row.coverMediaId),
          eq(mediaObject.workspaceId, row.workspaceId),
          eq(mediaObject.kind, "image"),
          eq(mediaObject.status, "ready"),
        ),
      )
      .limit(1);
    const large = media?.variants.large as { key: string; contentType?: string } | undefined;
    return large ? { key: large.key, contentType: large.contentType ?? "image/webp" } : null;
  }

  /** The TV's page (FR-I06, FR-I07). A GET never pairs (FR-I02). */
  async view(link: string, ipKey: string, cookieHeader: string | undefined): Promise<TvView> {
    const row = await this.find(link, ipKey);
    const now = new Date();
    const device = await this.deviceOf(row, cookieHeader);
    if (device) await this.seen(device, now);
    const current = device ? await this.stayNow(row, now) : null;
    const cover = await this.coverOf(row);
    return {
      name: row.propertyName,
      zone: zoneOf(row),
      cover: cover
        ? {
            url: await this.media.signedUrl(cover.key, cover.contentType),
            alt: row.coverAlt ?? row.propertyName,
          }
        : null,
      screen: device ? "paired" : await this.pairState(row, now),
      qr: device && current ? qrData(this.ticketUrl(device, current.id, now)) : null,
    };
  }

  /** «Usar este televisor» (FR-I02): the guide posts it; the page shows the outcome. */
  async pair(
    link: string,
    ipKey: string,
    cookieHeader: string | undefined,
  ): Promise<{ body: TvPairResponse; setCookie?: string }> {
    const row = await this.find(link, ipKey);
    if (await this.deviceOf(row, cookieHeader)) return { body: { screen: "paired" } };
    const paired = await this.pairScreen(row, "page");
    return {
      body: { screen: paired.screen },
      ...(paired.setCookie ? { setCookie: paired.setCookie } : {}),
    };
  }

  /**
   * The picture (FR-I07): a screen that only loads images pairs on its first load inside the
   * window, never freely; otherwise it gets the photo and logo without a QR.
   */
  async image(
    link: string,
    ipKey: string,
    cookieHeader: string | undefined,
  ): Promise<{ png: Buffer; setCookie?: string }> {
    const row = await this.find(link, ipKey);
    const now = new Date();
    let device = await this.deviceOf(row, cookieHeader);
    let setCookie: string | undefined;
    if (device) {
      await this.seen(device, now);
    } else if (row.pairingOpenUntil && row.pairingOpenUntil > now) {
      const paired = await this.pairScreen(row, "image");
      device = paired.device ?? null;
      setCookie = paired.setCookie;
    }
    const keepKey = device ? `screen:${device.id}` : `link:${row.screenId}`;
    const kept = this.images.get(keepKey);
    if (kept && kept.until > now.getTime()) {
      return { png: kept.png, ...(setCookie ? { setCookie } : {}) };
    }
    const current = device ? await this.stayNow(row, now) : null;
    const cover = await this.coverOf(row);
    const photo = cover ? await this.media.get(cover.key) : null;
    const png = await tvImage(
      photo,
      device && current ? qrData(this.ticketUrl(device, current.id, now)) : null,
    );
    this.keep(keepKey, png, now);
    return { png, ...(setCookie ? { setCookie } : {}) };
  }

  private keep(key: string, png: Buffer, now: Date): void {
    this.images.delete(key);
    if (this.images.size >= IMAGE_KEEP_MAX) {
      const oldest = this.images.keys().next().value;
      if (oldest !== undefined) this.images.delete(oldest);
    }
    this.images.set(key, { until: now.getTime() + IMAGE_KEEP_MS, png });
  }

  /**
   * The QR's ticket (FR-I05): its signature and expiry, the screen and its link still active, and
   * the stay still the TV's; then a session on the stay's link, as its `/s/` link would open one.
   */
  async exchange(
    ticket: string,
    ipKey: string,
    cookieHeader: string | undefined,
  ): Promise<{ body: StayExchangeResponse; setCookie?: string }> {
    await this.sessions.countExchange("tv", ipKey);
    const now = new Date();
    const read = readTvTicket(ticket, this.ticketKey, now);
    if (!read) throw unavailable();
    const [device] = await this.context.db
      .select({ screenId: tvScreenDevice.tvScreenId })
      .from(tvScreenDevice)
      .where(and(eq(tvScreenDevice.id, read.screenId), isNull(tvScreenDevice.removedAt)))
      .limit(1);
    const target = device ? await this.lookup(eq(tvScreen.id, device.screenId)) : null;
    if (!target) throw unavailable();
    const current = await this.stayNow(target, now);
    if (!current || current.id !== read.stayId || !target.publicId) throw unavailable();
    const linkId = await this.sessions.linkFor(
      {
        workspaceId: target.workspaceId,
        propertyId: target.propertyId,
        requireConfirmationCode: target.requireConfirmationCode ?? false,
      },
      current.id,
    );
    if (!linkId) throw unavailable();
    return this.sessions.open(
      {
        linkId,
        linkStatus: "active",
        workspaceId: target.workspaceId,
        propertyId: target.propertyId,
        stay: current,
        timeZone: target.timeZone,
        checkInTime: target.checkInTime,
        checkoutTime: target.checkoutTime,
        publicId: target.publicId,
      },
      cookieHeader,
      ipKey,
      "tv",
    );
  }
}
