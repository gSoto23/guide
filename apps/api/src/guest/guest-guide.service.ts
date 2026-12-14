import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, sql } from "drizzle-orm";
import type {
  GuestGuide,
  GuestItem,
  GuestLockedField,
  GuestMedia,
  GuidePreview,
  PreviewItem,
} from "@guidesk/contracts";
import { extra, guide, guideVersion, mediaObject, property, restrictedValue } from "@guidesk/db";
import {
  accessRows,
  emergencyNumberFor,
  encodePlusCode,
  googleMapsUrl,
  mainLanguage,
  straightLineKm,
  uberUrl,
  wazeUrl,
  type GuideLanguage,
  type Pin,
  type PrintedAddress,
} from "@guidesk/domain";
import { findCrDistrict, printHouseAddress } from "@guidesk/domain/cr-divisions";
import type { MediaStoragePort } from "@guidesk/integrations";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { PublishService } from "../guides/publish.service.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { extrasChannels, hostContact } from "../workspace-contact/host-contact.js";
import { GuestExtrasService } from "./extras.service.js";
import { GuestContext, unavailable, type GuestTarget } from "./guest-context.js";

/** Image and video variants a guest page may request (research R11). */
export const GUEST_MEDIA_VARIANTS = ["large", "small", "original"] as const;
export type GuestMediaVariant = (typeof GUEST_MEDIA_VARIANTS)[number];

const MEDIA_TYPES: Record<string, string> = {
  image: "image/webp",
  video: "video/mp4",
  document: "application/pdf",
};

function hhmm(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

/**
 * The hero's zone (spec 026 FR-001): the distrito and cantón from the house's distrito in Costa
 * Rica, else the city and region; null when the house has none of them.
 */
function zoneOf(
  facts: { districtCode: string | null; city: string | null; region: string | null } | undefined,
): string | null {
  if (!facts) return null;
  const match = facts.districtCode ? findCrDistrict(facts.districtCode) : undefined;
  const parts = match ? [match.district.name, match.canton.name] : [facts.city, facts.region];
  return (
    parts
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ") || null
  );
}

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
  ) {}

  async guide(publicId: string, lang: GuideLanguage | undefined): Promise<GuestGuide> {
    const target = await this.context.byPublicId(publicId);
    return this.context.run(async () => {
      const preview = await this.publish.preview(target.workspaceId, target.propertyId, {
        source: "published",
        ...(lang ? { lang } : {}),
      });
      return this.toGuest(target, preview);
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

  private async toGuest(target: GuestTarget, preview: GuidePreview): Promise<GuestGuide> {
    const db = this.context.db;
    const [facts] = await db
      .select({
        maxGuests: property.maxGuests,
        addressLine1: property.addressLine1,
        addressUnit: property.addressUnit,
        city: property.city,
        region: property.region,
        postalCode: property.postalCode,
        districtCode: property.districtCode,
        latitude: property.latitude,
        longitude: property.longitude,
        accessMethod: property.accessMethod,
        checkInNote: property.checkInNote,
        wifiNetwork: property.wifiNetwork,
        gateCodeFieldId: property.gateCodeFieldId,
        lockboxCodeFieldId: property.lockboxCodeFieldId,
        wifiPasswordFieldId: property.wifiPasswordFieldId,
        healthCenterName: property.healthCenterName,
        healthCenterPhone: property.healthCenterPhone,
        healthCenterHours: property.healthCenterHours,
        healthCenterLatitude: property.healthCenterLatitude,
        healthCenterLongitude: property.healthCenterLongitude,
      })
      .from(property)
      .where(and(eq(property.id, target.propertyId), eq(property.workspaceId, target.workspaceId)))
      .limit(1);
    const [published] = await db
      .select({ publishedAt: guide.publishedAt })
      .from(guide)
      .where(eq(guide.id, target.guideId))
      .limit(1);
    // restricted_value_public filters by the member's workspace, which guests don't have; read
    // the safe columns directly, scoped by the resolved workspace and property (research R12).
    const fields = await db
      .select({
        id: restrictedValue.id,
        kind: restrictedValue.kind,
        label: restrictedValue.label,
        publicValue: restrictedValue.publicValue,
        isSet: sql<boolean>`(${restrictedValue.valueCiphertext} IS NOT NULL)`,
      })
      .from(restrictedValue)
      .where(
        and(
          eq(restrictedValue.workspaceId, target.workspaceId),
          eq(restrictedValue.propertyId, target.propertyId),
        ),
      )
      .orderBy(asc(restrictedValue.createdAt));
    const lockedFields: GuestLockedField[] = fields
      .filter((field) => field.publicValue === null)
      .map((field) => ({
        id: field.id,
        kind: field.kind as GuestLockedField["kind"],
        label: field.label,
        set: Boolean(field.isSet),
      }));
    // Spec 026: the designated Wi-Fi password first, else any public one (feature 004 FR-018).
    const designatedWifi = fields.find((field) => field.id === facts?.wifiPasswordFieldId);
    const publicWifi =
      designatedWifi?.publicValue != null
        ? designatedWifi
        : fields.find((field) => field.kind === "wifi_password" && field.publicValue !== null);
    const setCode = (id: string | null | undefined) =>
      fields.find((field) => field.id === id && field.isSet && field.publicValue === null)?.id ??
      null;
    const address = facts ? printHouseAddress(facts) : null;
    const pin =
      facts?.latitude != null && facts.longitude != null
        ? { latitude: facts.latitude, longitude: facts.longitude }
        : null;
    const languages = preview.languages as GuideLanguage[];
    const sections = preview.sections
      .map((section) => ({
        id: section.id,
        kind: section.kind,
        title: section.title,
        cover:
          section.cover?.kind === "image" ? this.guestMedia(target.publicId, section.cover) : null,
        items: section.items
          .map((item) => this.item(target, preview.language as GuideLanguage, item))
          .filter((item): item is GuestItem => item !== null),
      }))
      .filter((section) => section.items.length > 0);
    return {
      publicId: target.publicId,
      language: preview.language as GuideLanguage,
      languages,
      primaryLanguage: mainLanguage(languages) as GuideLanguage,
      propertyName: preview.propertyName,
      zone: zoneOf(facts),
      timeZone: target.timeZone,
      country: target.country,
      emergencyNumber: emergencyNumberFor(target.country),
      facts: {
        checkInTime: hhmm(target.checkInTime),
        checkoutTime: hhmm(target.checkoutTime),
        maxGuests: facts?.maxGuests ?? null,
        address: address?.copyLine ?? null,
      },
      publishedAt: published?.publishedAt?.toISOString() ?? null,
      sections,
      lockedFields,
      wifi: {
        network: facts?.wifiNetwork ?? null,
        fieldId: publicWifi?.id ?? setCode(facts?.wifiPasswordFieldId),
        password: publicWifi?.publicValue ?? null,
      },
      // Spec 026 (FR-002): rows from the access method; a code's field only when it is set, and
      // its value only through the stay link's reveal.
      checkIn: {
        rows: accessRows(facts?.accessMethod).map((method) => ({
          method,
          fieldId:
            method === "gate"
              ? setCode(facts?.gateCodeFieldId)
              : method === "keybox"
                ? setCode(facts?.lockboxCodeFieldId)
                : null,
        })),
        note: facts?.checkInNote ?? null,
        stepsSectionId:
          preview.sections.find(
            (section) =>
              section.kind === "arrival" && section.items.some((item) => item.kind === "step"),
          )?.id ?? null,
      },
      address,
      map: this.map(pin, address, preview.propertyName),
      healthCenter: facts ? this.healthCenter(facts, pin) : null,
      contact: await hostContact(db, target.workspaceId),
      extrasChannels: await extrasChannels(db, target.workspaceId, target.propertyId).then(
        (channels) => ({ whatsapp: channels.whatsapp !== null, email: channels.email !== null }),
      ),
      blocks: sections
        .filter((section) => section.kind !== "emergency")
        .map((section) => {
          // Spec 032b R2: the block's own photo first, else its first photo.
          const photo =
            section.cover ?? section.items.find((item) => item.kind === "image")?.media;
          return {
            id: section.id,
            kind: section.kind,
            title: section.title,
            // Decorative: the tile's title names the block.
            photo: photo ? { url: photo.url, smallUrl: photo.smallUrl, alt: "" } : null,
          };
        }),
      // Feature 008: the Extras entry shows when the property has visible extras (FR-007).
      extras: { visible: (await this.extras.visible(db, target)).length > 0 },
      // Feature 015 FR-022: only Free-plan guides carry the Guidesk credit.
      credit: target.plan === "free",
      cover: await this.coverOf(target),
      // Spec 028 (FR-009, Q12): the Benefits entry, only where the zone has an offer.
      benefits: await this.benefits.guideSummary(target.workspaceId, target.propertyId),
    };
  }

  /**
   * The nearest health center the host entered (FR-015): its directions from its own pin, and the
   * straight-line distance only when the house has a pin too (research R17).
   */
  private healthCenter(
    facts: {
      healthCenterName: string | null;
      healthCenterPhone: string | null;
      healthCenterHours: string | null;
      healthCenterLatitude: number | null;
      healthCenterLongitude: number | null;
    },
    house: Pin | null,
  ): GuestGuide["healthCenter"] {
    if (!facts.healthCenterName) return null;
    const center =
      facts.healthCenterLatitude != null && facts.healthCenterLongitude != null
        ? { latitude: facts.healthCenterLatitude, longitude: facts.healthCenterLongitude }
        : null;
    return {
      name: facts.healthCenterName,
      hours: facts.healthCenterHours,
      phone: facts.healthCenterPhone,
      distanceKm: house && center ? straightLineKm(house, center) : null,
      directionsUrl: center ? googleMapsUrl(center) : null,
    };
  }

  /** «Cómo llegar» (FR-004, FR-005): the pin when set, else a search for the printed address. */
  private map(
    pin: Pin | null,
    address: PrintedAddress | null,
    houseName: string,
  ): GuestGuide["map"] {
    if (pin) {
      return {
        plusCode: encodePlusCode(pin.latitude, pin.longitude),
        googleUrl: googleMapsUrl(pin),
        wazeUrl: wazeUrl(pin),
        uberUrl: uberUrl(pin, houseName),
      };
    }
    if (!address) return null;
    return {
      plusCode: null,
      googleUrl: googleMapsUrl(address.copyLine),
      wazeUrl: wazeUrl(address.copyLine),
      uberUrl: null,
    };
  }

  private item(target: GuestTarget, language: GuideLanguage, item: PreviewItem): GuestItem | null {
    const base = {
      id: item.id,
      kind: item.kind,
      language: item.docLanguage as GuideLanguage,
      translated: item.docLanguage === language,
      doc: item.doc,
    };
    if (item.kind === "image" || item.kind === "video" || item.kind === "document") {
      const media = item.media ? this.guestMedia(target.publicId, item.media) : null;
      if (!media) return null;
      // A video's caption and a document's title are translated like any text; a photo has none.
      return { ...base, ...(item.kind === "image" ? { translated: true } : {}), media };
    }
    // Spec 026 (R14): a step's photo is optional, and a step without its photo still shows.
    if (item.kind === "step") {
      if (!item.doc) return null;
      const media = item.media ? this.guestMedia(target.publicId, item.media) : null;
      return { ...base, media };
    }
    if (item.kind === "fact") {
      if (!item.fact) return null;
      return { ...base, translated: true, fact: item.fact };
    }
    if (item.kind === "recommendation") {
      const rec = item.recommendation;
      if (!rec) return null;
      const benefit = rec.benefit !== undefined && rec.benefit !== "none";
      return {
        ...base,
        recommendation: {
          name: rec.name,
          category: rec.category,
          url: rec.url ?? null,
          address: rec.address ?? null,
          benefit,
          benefitKind: rec.benefit ?? null,
          personalTip: rec.personalTip ?? false,
        },
      };
    }
    return item.doc ? base : null;
  }

  private guestMedia(
    publicId: string,
    media: NonNullable<PreviewItem["media"]>,
  ): GuestMedia | null {
    if (media.status !== "ready") return null;
    const path = (variant: GuestMediaVariant) =>
      `/api/v1/guest/media/${publicId}/${media.id}/${variant}`;
    if (media.kind === "document") {
      return media.urls.original
        ? {
            kind: "document",
            url: path("original"),
            smallUrl: null,
            width: null,
            height: null,
            bytes: media.bytes ?? 0,
          }
        : null;
    }
    if (media.kind === "video") {
      return media.urls.original
        ? {
            kind: "video",
            url: path("original"),
            smallUrl: null,
            width: media.width,
            height: media.height,
          }
        : null;
    }
    const main = media.urls.large ? "large" : media.urls.original ? "original" : null;
    if (!main) return null;
    return {
      kind: "image",
      url: path(main),
      smallUrl: media.urls.small ? path("small") : null,
      width: media.width,
      height: media.height,
    };
  }
}
