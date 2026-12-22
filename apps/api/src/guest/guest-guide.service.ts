import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { houseView, type GuestGuide, type GuestMedia, type MediaView } from "@guidesk/contracts";
import { extra, guide, guideVersion, mediaObject } from "@guidesk/db";
import type { GuideLanguage } from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { PublishService } from "../guides/publish.service.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { GuestExtrasService } from "./extras.service.js";
import { buildGuestGuide, toGuestMedia, type GuestMediaVariant } from "./guest-guide.builder.js";
import { GuestContext, unavailable, type GuestTarget } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";

const MEDIA_TYPES: Record<string, string> = {
  image: "image/webp",
  video: "video/mp4",
  document: "application/pdf",
};

/**
 * The public guide (feature 004 FR-003 to FR-018, research R11): feature 003's published preview
 * for one language, read in the guest context, plus what the guest pages need. It never carries a
 * locked value; a Wi-Fi password appears only when the host made it public (FR-018).
 */
@Injectable()
export class GuestGuideService {
  constructor(
    private readonly context: GuestContext,
    private readonly publish: PublishService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
    private readonly extras: GuestExtrasService,
    private readonly benefits: BenefitsReadService,
    private readonly sessions: GuestSessions,
  ) {}

  /**
   * The whole guide for a stay session that may see it, else the house alone (spec 040 FR-H05).
   * Decided from the session row only.
   */
  async guide(
    publicId: string,
    lang: GuideLanguage | undefined,
    cookieHeader: string | undefined,
  ): Promise<GuestGuide> {
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.access(target, cookieHeader);
    return this.context.run(async () => {
      const content = await this.publish.content(target.workspaceId, target.propertyId, {
        source: "published",
        ...(lang ? { lang } : {}),
      });
      const parts = {
        media: (media: MediaView) => this.guestMedia(target.publicId, media),
        cover: await this.coverOf(target),
      };
      if (!device) {
        return houseView(
          await buildGuestGuide(this.context.db, target, content, {
            ...parts,
            extrasVisible: false,
            benefits: null,
          }),
        );
      }
      const { stay } = device.context;
      return buildGuestGuide(this.context.db, target, content, {
        ...parts,
        // Feature 008: the Extras entry shows when the property has visible extras (FR-007).
        extrasVisible: (await this.extras.visible(this.context.db, target)).length > 0,
        benefits: await this.benefits.guideSummary(target.workspaceId, target.propertyId, {
          id: device.stayId,
          checkInDate: stay.checkInDate,
          checkoutDate: stay.checkoutDate,
        }),
      });
    });
  }

  /** A signed URL for one media variant of the published guide, or `unavailable` (research R11). */
  async mediaUrl(publicId: string, mediaId: string, variant: GuestMediaVariant): Promise<string> {
    const target = await this.context.byPublicId(publicId);
    // Only media the published version references, the property's cover, or a visible extra's
    // photo (feature 016 FR-005): never draft or removed media.
    if (!(await this.isPhotoOf(target, mediaId))) await this.assertPublished(target, mediaId);
    const [row] = await this.context.db
      .select({
        kind: mediaObject.kind,
        status: mediaObject.status,
        variants: mediaObject.variants,
      })
      .from(mediaObject)
      .where(and(eq(mediaObject.id, mediaId), eq(mediaObject.workspaceId, target.workspaceId)))
      .limit(1);
    const stored = row?.status === "ready" ? row.variants[variant] : undefined;
    if (!row || !stored) throw unavailable();
    const type = (stored as { contentType?: string }).contentType ?? MEDIA_TYPES[row.kind]!;
    return this.media.signedUrl(stored.key, type);
  }

  /** The property's current cover or the photo of one of its visible extras (feature 016). */
  private async isPhotoOf(target: GuestTarget, mediaId: string): Promise<boolean> {
    if (target.coverMediaId === mediaId) return true;
    const [row] = await this.context.db
      .select({ id: extra.id })
      .from(extra)
      .where(
        and(
          eq(extra.propertyId, target.propertyId),
          eq(extra.workspaceId, target.workspaceId),
          eq(extra.visible, true),
          eq(extra.mediaId, mediaId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  private async assertPublished(target: GuestTarget, mediaId: string): Promise<void> {
    const [published] = await this.context.db
      .select({ id: guideVersion.id })
      .from(guide)
      .innerJoin(guideVersion, eq(guideVersion.id, guide.publishedVersionId))
      .where(
        and(
          eq(guide.id, target.guideId),
          // Spec 032b: a block's photo is published media too.
          sql`(jsonb_path_exists(${guideVersion.snapshot}, '$.sections[*].items[*] ? (@.mediaId == $id)', jsonb_build_object('id', ${mediaId}::text))
            OR jsonb_path_exists(${guideVersion.snapshot}, '$.sections[*] ? (@.coverMediaId == $id)', jsonb_build_object('id', ${mediaId}::text)))`,
        ),
      )
      .limit(1);
    if (!published) throw unavailable();
  }

  /** Feature 016: the cover for guests, on the gated guest media path. */
  private async coverOf(target: GuestTarget): Promise<GuestGuide["cover"]> {
    if (!target.coverMediaId) return null;
    const [row] = await this.context.db
      .select({
        width: mediaObject.width,
        height: mediaObject.height,
        variants: mediaObject.variants,
      })
      .from(mediaObject)
      .where(
        and(
          eq(mediaObject.id, target.coverMediaId),
          eq(mediaObject.workspaceId, target.workspaceId),
          eq(mediaObject.kind, "image"),
          eq(mediaObject.status, "ready"),
        ),
      )
      .limit(1);
    if (!row) return null;
    const path = (variant: string) =>
      `/api/v1/guest/media/${target.publicId}/${target.coverMediaId}/${variant}`;
    return {
      url: path("large"),
      smallUrl: row.variants.small ? path("small") : null,
      width: row.width,
      height: row.height,
      alt: target.coverAlt ?? target.propertyName,
    };
  }

  /** A media object on the gated guest media path (research R11). */
  private guestMedia(publicId: string, media: MediaView): GuestMedia | null {
    return toGuestMedia(media, (variant: GuestMediaVariant) =>
      media.urls[variant] ? `/api/v1/guest/media/${publicId}/${media.id}/${variant}` : null,
    );
  }
}
