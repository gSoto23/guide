import { Inject, Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { stayLink, type GuideSessionOrigin } from "@guidesk/db";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { GuestContext, unavailable } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";
import { StayLinkSecrets } from "./stay-link-secrets.js";

/** Requests per hour per network address (hashed like every guest limit), refused ones included. */
const SHARE_PER_ADDRESS_HOUR = 30;
/** Requests per hour per device session. */
const SHARE_PER_SESSION_HOUR = 10;
/** Spec 044 FR-C05: sessions that saw the stay link or the booking's code; never the TV's QR. */
export const MAY_SHARE: ReadonlySet<GuideSessionOrigin | null> = new Set([
  "stay_link",
  "reservation",
]);

/**
 * Spec 044 Part C (FR-C04): the stay link a guest's device shares with the rest of the group, so
 * every phone opens the same stay and the same Benefits code. The one guest route that hands out a
 * restricted value, under the auditor's conditions of 2026-12-27:
 *
 * - the session's own link (`guide_session.stay_link_id`), only while it is active: after the host
 *   replaces the link, a device on the old one gets nothing, so the replace holds;
 * - the Benefits window (ADR-0017): active link, active stay, until the end of checkout + 30;
 * - only a session opened by the stay link or the booking's code, never by the TV;
 * - every refusal is the same 404 as an unknown house;
 * - the URL only: never the confirmation code, the Airbnb code or stay data; nothing is created,
 *   revived or touched (the host's `last_copied_*` stay theirs);
 * - decrypted in the system context by `StayLinkSecrets.token()`; logged as an event with the stay
 *   as target and no actor, never with the URL.
 */
@Injectable()
export class GuestShareLinks {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly rateLimit: RateLimitService,
    private readonly secrets: StayLinkSecrets,
    private readonly securityLog: SecurityLogService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private async limit(key: string, perHour: number): Promise<void> {
    const result = await this.rateLimit.consume(key, perHour, 3600);
    if (!result.allowed) throw unavailable();
  }

  async link(
    publicId: string,
    cookieHeader: string | undefined,
    ipKey: string,
  ): Promise<{ url: string }> {
    // Counted before anything is looked up, so refused requests count too.
    await this.limit(`guest-share:ip:${ipKey}`, SHARE_PER_ADDRESS_HOUR);
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.benefitsAccess(target, cookieHeader);
    if (!device) throw unavailable();
    await this.limit(`guest-share:session:${device.sessionId}`, SHARE_PER_SESSION_HOUR);
    if (!MAY_SHARE.has(device.openedBy)) throw unavailable();
    const [link] = await this.context.db
      .select({
        id: stayLink.id,
        tokenCiphertext: stayLink.tokenCiphertext,
        dataKeyId: stayLink.dataKeyId,
      })
      .from(stayLink)
      .where(
        and(
          eq(stayLink.id, device.stayLinkId),
          eq(stayLink.workspaceId, target.workspaceId),
          eq(stayLink.status, "active"),
        ),
      )
      .limit(1);
    if (!link) throw unavailable();
    const token = await this.secrets.token(
      target.workspaceId,
      link.id,
      link.dataKeyId,
      link.tokenCiphertext,
    );
    await this.securityLog.record({
      type: "guide.stay_link_shared",
      outcome: "success",
      workspaceId: target.workspaceId,
      targetType: "stay",
      targetId: device.stayId,
      metadata: { propertyId: target.propertyId, stayId: device.stayId },
    });
    return { url: `${this.config.GUIDE_URL.replace(/\/$/, "")}/s/${token}` };
  }
}
