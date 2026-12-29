import { Injectable } from "@nestjs/common";
import { and, eq, isNotNull, type SQL } from "drizzle-orm";
import {
  houseView,
  type GuestGuide,
  type GuidePreview,
  type PreviewQuery,
  type StaffGuideView,
} from "@guidesk/contracts";
import { guide, mediaObject, property, workspace } from "@guidesk/db";
import { addDays, todayIn, type GuideLanguage } from "@guidesk/domain";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { qrData } from "../benefits/qr.js";
import { ApiProblem } from "../common/problem.js";
import { GuideViewService } from "../guides/guide-view.service.js";
import { PublishService } from "../guides/publish.service.js";
import { GuestExtrasService } from "./extras.service.js";
import { GuestContext } from "./guest-context.js";
import { buildGuestGuide, toGuestMedia, type GuestPageTarget } from "./guest-guide.builder.js";

/** The sample Benefits code the preview shows (spec 032c FR-022): never a real stay's code. */
const SAMPLE_BENEFIT_CODE = "EJEMPLO";

/** The preview's links: no property link is opened from it (spec 032c R1). */
const PREVIEW_PUBLIC_ID = "preview";

/**
 * «Vista previa» (spec 032c US3, R2): the guest page's own data for the content and language
 * the host chose. It is the member's read first (the guide's content under the request's
 * workspace and role), then the guest page is built as the guest route builds it, with the
 * portal's media and a sample Benefits code. It records nothing: no open, session, reveal or
 * reply (FR-024).
 */
@Injectable()
export class GuidePreviewService {
  constructor(
    private readonly context: GuestContext,
    private readonly publish: PublishService,
    private readonly views: GuideViewService,
    private readonly extras: GuestExtrasService,
    private readonly benefits: BenefitsReadService,
  ) {}

  async preview(
    workspaceId: string,
    propertyId: string,
    query: Omit<PreviewQuery, "view"> & { view?: PreviewQuery["view"] },
    /** Guidesk support sees no Wi-Fi password and no check-in note (spec 046 FR-C15, B2). */
    support = false,
  ): Promise<GuidePreview> {
    // The member's read: `404` for removed houses, other workspaces and missing versions.
    const content = await this.publish.content(workspaceId, propertyId, query);
    const target = await this.target(workspaceId, propertyId);
    // The system handle, as the guest route uses it (#104 audit S1, T-02). The guest builder reads
    // restricted_value's set state and the guest route's columns, which the member's RLS role
    // doesn't grant. It is safe here because the member's read above already passed for this
    // workspace and property, and every query below is scoped by both ids.
    const db = this.context.db;
    const guestGuide = await buildGuestGuide(db, target, content, {
      // The portal's signed addresses: drafts have media the guest route never serves.
      media: (media) => toGuestMedia(media, (variant) => media.urls[variant] ?? null),
      cover: await this.cover(target),
      extrasVisible: (await this.extras.visible(db, target)).length > 0,
      benefits: (await this.benefits.showsCard(workspaceId, propertyId))
        ? sampleBenefits(target.timeZone)
        : null,
      // Spec 044 FR-C06: the preview draws the row as a stay session sees it; it opens nothing.
      share: { codeRequired: target.requireConfirmationCode },
    });
    const view = query.view ?? "property";
    // Spec 040 FR-H05: the house link alone and an ended stay see the house only.
    const shown = view === "stay" ? guestGuide : houseView(guestGuide);
    return {
      source: content.source,
      version: content.versionNumber,
      guidePublished: content.guidePublished,
      languages: content.languages,
      language: content.language,
      view,
      guide: support ? withoutHiddenValues(shown) : shown,
    };
  }

  /**
   * Spec 047 FR-A02 to FR-A06: a house's published guide for staff in Admin. Staff aren't members,
   * so it reads as the guest route does: the house first, checked on both ids (active, in an active
   * account, with a published guide), then the published version in the guest context, every query
   * scoped by both ids. The stay view, with the sample Benefits code, the preview's placeholder link
   * id and no share row, and without the hidden values. It records nothing: no open, session, reveal
   * or reply; the caller writes the admin record.
   */
  async staffView(
    workspaceId: string,
    propertyId: string,
    lang: GuideLanguage | undefined,
  ): Promise<StaffGuideView> {
    const target = await this.target(workspaceId, propertyId, true);
    if (!target.publishedAt) throw new ApiProblem(404, "not_found");
    const publishedAt = target.publishedAt;
    return this.context.run(async () => {
      const content = await this.publish.content(workspaceId, propertyId, {
        source: "published",
        ...(lang ? { lang } : {}),
      });
      const db = this.context.db;
      const guestGuide = await buildGuestGuide(db, target, content, {
        media: (media) => toGuestMedia(media, (variant) => media.urls[variant] ?? null),
        cover: await this.cover(target),
        extrasVisible: (await this.extras.visible(db, target)).length > 0,
        benefits: (await this.benefits.showsCard(workspaceId, propertyId))
          ? sampleBenefits(target.timeZone)
          : null,
        share: null,
      });
      return {
        source: "published",
        version: content.versionNumber ?? 0,
        guidePublished: true,
        languages: content.languages,
        language: content.language,
        view: "stay",
        guide: withoutHiddenValues(guestGuide),
        accountName: target.accountName,
        propertyName: target.propertyName,
        publishedAt: publishedAt.toISOString(),
      };
    });
  }

  /**
   * The house as the guest page needs it, read after the member's read above passed; for the staff
   * view (`published`), only an active house of an active account with a published guide.
   */
  private async target(
    workspaceId: string,
    propertyId: string,
    published = false,
  ): Promise<
    GuestPageTarget & {
      coverMediaId: string | null;
      coverAlt: string | null;
      propertyName: string;
      requireConfirmationCode: boolean;
      accountName: string;
      publishedAt: Date | null;
    }
  > {
    const scope: SQL[] = [eq(property.id, propertyId), eq(property.workspaceId, workspaceId)];
    if (published) {
      scope.push(
        eq(property.status, "active"),
        eq(workspace.status, "active"),
        eq(guide.status, "published"),
        isNotNull(guide.publishedVersionId),
      );
    }
    const [row] = await this.context.db
      .select({
        guideId: guide.id,
        propertyName: property.name,
        timeZone: property.timeZone,
        country: property.country,
        checkInTime: property.checkInTime,
        checkoutTime: property.checkoutTime,
        plan: property.plan,
        coverMediaId: property.coverMediaId,
        coverAlt: property.coverAlt,
        requireConfirmationCode: guide.requireConfirmationCode,
        accountName: workspace.name,
        publishedAt: guide.publishedAt,
      })
      .from(property)
      .innerJoin(guide, eq(guide.propertyId, property.id))
      .innerJoin(workspace, eq(workspace.id, property.workspaceId))
      .where(and(...scope))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return {
      ...row,
      workspaceId,
      propertyId,
      publicId: PREVIEW_PUBLIC_ID,
      timeZone: row.timeZone ?? "UTC",
    };
  }

  /** Feature 016: the house's cover, with the portal's signed addresses. */
  private async cover(target: {
    workspaceId: string;
    coverMediaId: string | null;
    coverAlt: string | null;
    propertyName: string;
  }): Promise<GuestGuide["cover"]> {
    if (!target.coverMediaId) return null;
    const [row] = await this.context.db
      .select()
      .from(mediaObject)
      .where(
        and(
          eq(mediaObject.id, target.coverMediaId),
          eq(mediaObject.workspaceId, target.workspaceId),
          eq(mediaObject.kind, "image"),
        ),
      )
      .limit(1);
    if (!row) return null;
    const view = await this.views.mediaView(row);
    const url = view.status === "ready" ? (view.urls.large ?? view.urls.original) : undefined;
    if (!url) return null;
    return {
      url,
      smallUrl: view.urls.small ?? null,
      width: view.width,
      height: view.height,
      alt: target.coverAlt ?? target.propertyName,
    };
  }
}

/**
 * What Guidesk staff never see in a guide (spec 046 FR-C15 and B2; spec 047 FR-A04): the Wi-Fi
 * password, also when the host shares it with guests, and the check-in note. Locked codes never
 * reach the guest page as values. One helper for support's preview and the staff view, so a value
 * hidden later is hidden in both.
 */
function withoutHiddenValues(guestGuide: GuestGuide): GuestGuide {
  return {
    ...guestGuide,
    wifi: { ...guestGuide.wifi, password: null },
    checkIn: { ...guestGuide.checkIn, note: null },
  };
}

/** The Benefits card's sample (spec 032c R2): valid for three days from the house's today. */
function sampleBenefits(timeZone: string): NonNullable<GuestGuide["benefits"]> {
  return {
    code: {
      state: "active",
      code: SAMPLE_BENEFIT_CODE,
      validUntil: addDays(todayIn(timeZone), 3),
      qr: qrData(SAMPLE_BENEFIT_CODE),
    },
  };
}
