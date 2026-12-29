import { and, asc, eq, sql } from "drizzle-orm";
import type {
  GuestGuide,
  GuestItem,
  GuestLockedField,
  GuestMedia,
  GuestSection,
  MediaView,
} from "@guidesk/contracts";
import { guide, property, restrictedValue, type Database } from "@guidesk/db";
import {
  accessRows,
  emergencyNumberFor,
  encodePlusCode,
  googleMapsUrl,
  mapLinks,
  mainLanguage,
  straightLineKm,
  type GuideLanguage,
  type Pin,
  type PrintedAddress,
} from "@guidesk/domain";
import { placeLine, printHouseAddress } from "@guidesk/domain/cr-divisions";
import type { ContentItem, GuideContent } from "../guides/guide-content.js";
import { extrasChannels, hostContact } from "../workspace-contact/host-contact.js";

/**
 * The guest page's data (spec 032c R2): feature 004's guest guide built from a guide's content.
 * The guest route builds it from the published guide; the host's preview builds it from the
 * content the host chose, with the portal's media and a sample Benefits code. It never carries a
 * locked value; a Wi-Fi password appears only when the host made it public (FR-018).
 */

/** Image and video variants a guest page may request (research R11). */
export const GUEST_MEDIA_VARIANTS = ["large", "small", "original"] as const;
export type GuestMediaVariant = (typeof GUEST_MEDIA_VARIANTS)[number];

/** The house the page is for. */
export interface GuestPageTarget {
  workspaceId: string;
  propertyId: string;
  guideId: string;
  /** The property link's ID, for the page's links. */
  publicId: string;
  timeZone: string;
  country: string | null;
  checkInTime: string | null;
  checkoutTime: string | null;
  /** The house's plan (spec 034a FR-023), for the Free-plan credit on the guide (feature 015). */
  plan: string;
}

/** What differs between the guest route and the preview. */
export interface GuestPageParts {
  /** A media object as the page shows it, or null when it cannot show (not ready, no file). */
  media: (media: MediaView) => GuestMedia | null;
  cover: GuestGuide["cover"];
  extrasVisible: boolean;
  benefits: GuestGuide["benefits"];
  share: GuestGuide["share"];
}

/**
 * A media view as a guest page's media, with `url` giving each variant's address (null when the
 * variant is missing). Documents and videos use the original; photos the large and small ones.
 */
export function toGuestMedia(
  media: MediaView,
  url: (variant: GuestMediaVariant) => string | null,
): GuestMedia | null {
  if (media.status !== "ready") return null;
  if (media.kind === "document") {
    const original = url("original");
    return original
      ? {
          kind: "document",
          url: original,
          smallUrl: null,
          width: null,
          height: null,
          bytes: media.bytes ?? 0,
        }
      : null;
  }
  if (media.kind === "video") {
    const original = url("original");
    return original
      ? { kind: "video", url: original, smallUrl: null, width: media.width, height: media.height }
      : null;
  }
  const main = url("large") ?? url("original");
  if (!main) return null;
  return {
    kind: "image",
    url: main,
    smallUrl: url("small"),
    width: media.width,
    height: media.height,
  };
}

function hhmm(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

/**
 * The hero's zone (spec 026 FR-001): the distrito and cantón from the house's distrito in Costa
 * Rica, else the city and region, each name once (spec 041 FR-023); null when the house has none.
 */
export function zoneOf(
  facts: { districtCode: string | null; city: string | null; region: string | null } | undefined,
): string | null {
  return facts ? placeLine(facts.districtCode, [facts.city, facts.region]) : null;
}

/**
 * Spec 047 FR-C04: the arrival block behind «Ver los pasos con fotos», only when one of its steps
 * has a photo or a video that can show. Written steps alone stay on the block's own tile.
 */
export function stepsSectionOf(sections: readonly GuestSection[]): string | null {
  return (
    sections.find(
      (section) =>
        section.kind === "arrival" &&
        section.items.some(
          (item) =>
            item.kind === "step" && (item.media?.kind === "image" || item.media?.kind === "video"),
        ),
    )?.id ?? null
  );
}

export async function buildGuestGuide(
  db: Database,
  target: GuestPageTarget,
  content: GuideContent,
  parts: GuestPageParts,
): Promise<GuestGuide> {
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
  const languages = content.languages as GuideLanguage[];
  const sections = content.sections
    .map((section) => ({
      id: section.id,
      kind: section.kind,
      title: section.title,
      cover: section.cover?.kind === "image" ? parts.media(section.cover) : null,
      items: section.items
        .map((item) => guestItem(parts, content.language as GuideLanguage, item))
        .filter((item): item is GuestItem => item !== null),
    }))
    .filter((section) => section.items.length > 0);
  return {
    access: "stay",
    publicId: target.publicId,
    language: content.language as GuideLanguage,
    languages,
    primaryLanguage: mainLanguage(languages) as GuideLanguage,
    propertyName: content.propertyName,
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
      stepsSectionId: stepsSectionOf(sections),
    },
    address,
    map: mapOf(pin, address, content.propertyName),
    healthCenter: facts ? healthCenterOf(facts, pin) : null,
    contact: await hostContact(db, target.workspaceId),
    extrasChannels: await extrasChannels(db, target.workspaceId, target.propertyId).then(
      (channels) => ({ whatsapp: channels.whatsapp !== null, email: channels.email !== null }),
    ),
    blocks: sections
      .filter((section) => section.kind !== "emergency")
      .map((section) => {
        // Spec 032b R2: the block's own photo first, else its first photo.
        const photo = section.cover ?? section.items.find((item) => item.kind === "image")?.media;
        return {
          id: section.id,
          kind: section.kind,
          title: section.title,
          // Decorative: the tile's title names the block.
          photo: photo
            ? {
                url: photo.url,
                smallUrl: photo.smallUrl,
                width: photo.width,
                height: photo.height,
                alt: "",
              }
            : null,
        };
      }),
    // Feature 008: the Extras entry shows when the property has visible extras (FR-007).
    extras: { visible: parts.extrasVisible },
    // Feature 015 FR-022: only Free-plan guides carry the Guidesk credit.
    credit: target.plan === "free",
    cover: parts.cover,
    // Spec 028 (FR-009, Q12): the Benefits entry, only where the zone has an offer.
    benefits: parts.benefits,
    // Spec 044 FR-C06: the group-share row goes with the Benefits card.
    share: parts.benefits ? parts.share : null,
  };
}

/**
 * The nearest health center the host entered (FR-015): its directions from its own pin, and the
 * straight-line distance only when the house has a pin too (research R17).
 */
function healthCenterOf(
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
function mapOf(
  pin: Pin | null,
  address: PrintedAddress | null,
  houseName: string,
): GuestGuide["map"] {
  const links = mapLinks(pin, address?.copyLine ?? null, houseName);
  if (!links) return null;
  return { plusCode: pin ? encodePlusCode(pin.latitude, pin.longitude) : null, ...links };
}

function guestItem(
  parts: GuestPageParts,
  language: GuideLanguage,
  item: ContentItem,
): GuestItem | null {
  const base = {
    id: item.id,
    kind: item.kind,
    language: item.docLanguage as GuideLanguage,
    translated: item.docLanguage === language,
    doc: item.doc,
  };
  if (item.kind === "image" || item.kind === "video" || item.kind === "document") {
    const media = item.media ? parts.media(item.media) : null;
    if (!media) return null;
    // A video's caption and a document's title are translated like any text; a photo has none.
    return { ...base, ...(item.kind === "image" ? { translated: true } : {}), media };
  }
  // Spec 026 (R14): a step's photo is optional, and a step without its photo still shows.
  if (item.kind === "step") {
    if (!item.doc) return null;
    const media = item.media ? parts.media(item.media) : null;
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
