import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type {
  BenefitsBusinessCard,
  CodeState,
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestBenefitsMe,
  GuestPhoto,
} from "@guidesk/contracts";
import {
  benefitCode,
  missingPurchaseReport,
  networkImage,
  pointsEntry,
  property,
  souvenir,
  stay,
  zone,
  zoneDistrict,
  type DbHandle,
} from "@guidesk/db";
import {
  addDays,
  benefitCodeValidity,
  distanceMeters,
  formatPercentBp,
  googleMapsUrl,
  isOpenNow,
  MISSING_REPORTS_PER_CODE,
  stayForPropertyLink,
  type BusinessHours,
  type GuideLanguage,
  type Pin,
} from "@guidesk/domain";
import { findCrDistrict, printHouseAddress } from "@guidesk/domain/cr-divisions";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { qrData } from "./qr.js";

/** A property's place for Benefits: its zone comes from its distrito (spec 028 FR-008). */
export interface BenefitsPlace {
  workspaceId: string;
  propertyId: string;
  /** The property's zone, or `America/Costa_Rica` when unset (research R4). */
  timeZone: string;
  checkoutTime: string | null;
  pin: Pin | null;
  zone: { id: string; name: string } | null;
}

/** A business in the network with its current offer (spec 027 FR-018). */
type NetworkBusinessRow = {
  id: string;
  name: string;
  category: "food" | "tours" | "souvenirs";
  latitude: number | null;
  longitude: number | null;
  district_code: string | null;
  address_line1: string | null;
  postal_code: string | null;
  hours: BusinessHours;
  instagram_url: string | null;
  tiktok_url: string | null;
  guest_discount_bp: number;
  condition_es: string;
  condition_en: string | null;
};

export interface StayCodeRow {
  code: string;
  checkInDate: string;
  checkoutDate: string;
  extendedUntil: string | null;
  revokedAt: Date | null;
}

const BENEFITS_TIME_ZONE = "America/Costa_Rica";
export const MAX_GUEST_PHOTOS = 6;
/** Points entries returned to the stay link, newest first (contracts/api.md). */
const MAX_POINTS_ENTRIES = 100;

const todayIn = (timeZone: string, now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);

/** The guest network media route for one image (research R10). */
const networkPhotoUrl = (imageId: string, variant: "small" | "large") =>
  `/api/v1/guest/media/network/${imageId}/${variant}`;

/**
 * Spec 028 guest reads (research R8 to R11), in the system context: every query is scoped by the
 * property resolved from the guide link and by the property's zone, never by client input.
 */
@Injectable()
export class BenefitsReadService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get db() {
    return this.handle.db;
  }

  async placeOf(workspaceId: string, propertyId: string): Promise<BenefitsPlace> {
    const [row] = await this.db
      .select({
        timeZone: property.timeZone,
        checkoutTime: property.checkoutTime,
        latitude: property.latitude,
        longitude: property.longitude,
        country: property.country,
        zoneId: zone.id,
        zoneName: zone.name,
      })
      .from(property)
      .leftJoin(zoneDistrict, eq(zoneDistrict.districtCode, property.districtCode))
      .leftJoin(zone, eq(zone.id, zoneDistrict.zoneId))
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return {
      workspaceId,
      propertyId,
      timeZone: row.timeZone ?? BENEFITS_TIME_ZONE,
      checkoutTime: row.checkoutTime,
      pin:
        row.latitude !== null && row.longitude !== null
          ? { latitude: row.latitude, longitude: row.longitude }
          : null,
      zone:
        row.country === "CR" && row.zoneId && row.zoneName
          ? { id: row.zoneId, name: row.zoneName }
          : null,
    };
  }

  /**
   * `GuestGuide.benefits` (FR-009, Q12): null without a zone, or when no business of the zone is
   * in the network with a current offer.
   */
  async guideSummary(
    workspaceId: string,
    propertyId: string,
    now = new Date(),
  ): Promise<{ zoneName: string; propertyLinkCode: CodeState } | null> {
    const place = await this.placeOf(workspaceId, propertyId);
    if (!place.zone || !(await this.zoneHasOffers(place.zone.id))) return null;
    return { zoneName: place.zone.name, propertyLinkCode: await this.propertyLinkCode(place, now) };
  }

  /** G4 (FR-011 to FR-013): the zone's businesses with a current offer, nearest first. */
  async list(
    workspaceId: string,
    propertyId: string,
    lang: GuideLanguage,
    now = new Date(),
  ): Promise<GuestBenefits> {
    const place = await this.placeOf(workspaceId, propertyId);
    if (!place.zone) throw new ApiProblem(404, "not_found");
    const rows = await this.networkBusinesses(place.zone.id);
    if (rows.length === 0) throw new ApiProblem(404, "not_found");
    const photos = await this.photosOf(rows.map((row) => row.id));
    const businesses = rows
      .map((row) => {
        const first = photos.get(row.id)?.[0];
        return {
          ...this.cardOf(row, place, lang),
          photo: first ? { ...first, alt: row.name } : null,
        };
      })
      .sort(byDistanceThenName);
    return {
      zoneName: place.zone.name,
      propertyLinkCode: await this.propertyLinkCode(place, now),
      businesses,
    };
  }

  /** G5 (FR-014 to FR-016): one business of the property's zone, in the network, with an offer. */
  async business(
    workspaceId: string,
    propertyId: string,
    businessId: string,
    lang: GuideLanguage,
    now = new Date(),
  ): Promise<GuestBenefitsBusiness> {
    const place = await this.placeOf(workspaceId, propertyId);
    if (!place.zone) throw new ApiProblem(404, "not_found");
    const [row] = await this.networkBusinesses(place.zone.id, businessId);
    if (!row) throw new ApiProblem(404, "not_found");
    const photos = ((await this.photosOf([row.id], "large")).get(row.id) ?? []).map((photo) => ({
      ...photo,
      alt: row.name,
    }));
    const pin =
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null;
    const address = addressOf(row);
    return {
      ...this.cardOf(row, place, lang),
      photos,
      openNow: isOpenNow(row.hours, place.timeZone, now),
      hours: row.hours,
      address,
      pin,
      links: {
        instagram: row.instagram_url,
        tiktok: row.tiktok_url,
        directions: pin ? googleMapsUrl(pin) : address ? googleMapsUrl(address) : null,
      },
      souvenirs: row.category === "souvenirs" ? await this.souvenirsOf(row.id) : null,
      propertyLinkCode: await this.propertyLinkCode(place, now),
    };
  }

  /**
   * The code the property link shows (research R9): the stay that counts now, earliest first; never
   * an expired code, and nothing outside a stay.
   */
  async propertyLinkCode(place: BenefitsPlace, now: Date): Promise<CodeState> {
    const current = await this.currentStay(place, now);
    if (!current?.code) return { state: "none" };
    const state = this.codeState(
      {
        code: current.code.code,
        checkInDate: current.checkInDate,
        checkoutDate: current.checkoutDate,
        extendedUntil: current.code.extendedUntil,
      },
      place.timeZone,
      now,
    );
    return state.state === "active" ? state : { state: "none" };
  }

  /** The stay that counts now for the property link (research R9), with its live code. */
  async currentStay(place: BenefitsPlace, now: Date) {
    const today = todayIn(place.timeZone, now);
    const stays = await this.db
      .select({
        id: stay.id,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
        checkoutTime: stay.checkoutTime,
      })
      .from(stay)
      .where(
        and(
          eq(stay.workspaceId, place.workspaceId),
          eq(stay.propertyId, place.propertyId),
          eq(stay.status, "active"),
          eq(stay.mayBeBlock, false),
          isNull(stay.duplicateOfId),
          lte(stay.checkInDate, today),
          gte(stay.checkoutDate, addDays(today, -1)),
        ),
      );
    const current = stayForPropertyLink(stays, place, now);
    if (!current) return null;
    return { ...current, code: await this.liveCodeOf(current.id) };
  }

  async liveCodeOf(
    stayId: string,
  ): Promise<{ id: string; code: string; extendedUntil: string | null } | undefined> {
    const [row] = await this.db
      .select({
        id: benefitCode.id,
        code: benefitCode.code,
        extendedUntil: benefitCode.extendedUntil,
      })
      .from(benefitCode)
      .where(and(eq(benefitCode.stayId, stayId), isNull(benefitCode.revokedAt)))
      .limit(1);
    return row;
  }

  /** A code's state for a guest (FR-003, FR-017): revoked codes are not shown. */
  codeState(
    row: Omit<StayCodeRow, "revokedAt"> & { revokedAt?: Date | null },
    timeZone: string,
    now: Date,
  ): CodeState {
    const validity = benefitCodeValidity(
      {
        checkInDate: row.checkInDate,
        checkoutDate: row.checkoutDate,
        extendedUntil: row.extendedUntil,
        revokedAt: row.revokedAt ?? null,
        timeZone,
      },
      now,
    );
    switch (validity.state) {
      case "active":
        return {
          state: "active",
          code: row.code,
          validUntil: validity.lastDay,
          qr: qrData(this.verifyUrl(row.code)),
        };
      case "upcoming":
        return { state: "upcoming", validFrom: row.checkInDate };
      case "expired":
        return { state: "expired", validUntil: validity.lastDay };
      default:
        return { state: "none" };
    }
  }

  /** What the QR opens: the business panel's check page (FR-005; the portal until spec 029). */
  verifyUrl(code: string): string {
    return new URL(`/v/${code}`, this.config.PORTAL_URL).toString();
  }

  /** In-network businesses of the zone with a current offer, optionally one of them. */
  async networkBusinesses(zoneId: string, businessId?: string): Promise<NetworkBusinessRow[]> {
    const result = await this.db.execute<NetworkBusinessRow>(sql`
      SELECT b.id, b.name, b.category, b.latitude, b.longitude, b.district_code, b.address_line1,
             b.postal_code, b.hours, b.instagram_url, b.tiktok_url,
             o.guest_discount_bp, o.condition_es, o.condition_en
      FROM business b
      JOIN zone_district zd ON zd.district_code = b.district_code AND zd.zone_id = ${zoneId}
      JOIN LATERAL (
        SELECT bo.guest_discount_bp, bo.condition_es, bo.condition_en
        FROM business_offer bo
        WHERE bo.business_id = b.id AND bo.valid_from <= now()
        ORDER BY bo.valid_from DESC
        LIMIT 1
      ) o ON true
      WHERE b.status IN ('active', 'warned')
        ${businessId ? sql`AND b.id = ${businessId}` : sql``}
      ORDER BY b.name, b.id`);
    return result.rows;
  }

  /** The zone's businesses for the missing-purchase sheet (FR-024). */
  async zoneBusinessNames(zoneId: string): Promise<{ id: string; name: string }[]> {
    return (await this.networkBusinesses(zoneId)).map((row) => ({ id: row.id, name: row.name }));
  }

  private async zoneHasOffers(zoneId: string): Promise<boolean> {
    const result = await this.db.execute<{ found: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM business b
        JOIN zone_district zd ON zd.district_code = b.district_code AND zd.zone_id = ${zoneId}
        WHERE b.status IN ('active', 'warned')
          AND EXISTS (
            SELECT 1 FROM business_offer bo WHERE bo.business_id = b.id AND bo.valid_from <= now()
          )
      ) AS found`);
    return Boolean(result.rows[0]?.found);
  }

  private cardOf(
    row: NetworkBusinessRow,
    place: BenefitsPlace,
    lang: GuideLanguage,
  ): Omit<BenefitsBusinessCard, "photo"> {
    const pin =
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null;
    const percent = formatPercentBp(row.guest_discount_bp, lang);
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      offer: {
        text: lang === "en" ? `${percent} off` : `${percent} de descuento`,
        condition: (lang === "en" ? row.condition_en : null) ?? row.condition_es,
      },
      distanceMeters: pin && place.pin ? Math.round(distanceMeters(place.pin, pin)) : null,
    };
  }

  /** Ready photos per business, in order (at most six each). */
  private async photosOf(
    businessIds: readonly string[],
    variant: "small" | "large" = "small",
  ): Promise<Map<string, GuestPhoto[]>> {
    const byBusiness = new Map<string, GuestPhoto[]>();
    if (businessIds.length === 0) return byBusiness;
    const rows = await this.db
      .select({ id: networkImage.id, businessId: networkImage.businessId })
      .from(networkImage)
      .where(
        and(inArray(networkImage.businessId, [...businessIds]), eq(networkImage.status, "ready")),
      )
      .orderBy(asc(networkImage.position), asc(networkImage.createdAt));
    for (const row of rows) {
      if (!row.businessId) continue;
      const list = byBusiness.get(row.businessId) ?? [];
      if (list.length < MAX_GUEST_PHOTOS) {
        list.push({ url: networkPhotoUrl(row.id, variant), alt: "" });
      }
      byBusiness.set(row.businessId, list);
    }
    return byBusiness;
  }

  private async souvenirsOf(shopId: string) {
    const rows = await this.db
      .select({
        id: souvenir.id,
        name: souvenir.name,
        points: souvenir.points,
        imageId: networkImage.id,
      })
      .from(souvenir)
      .leftJoin(
        networkImage,
        and(eq(networkImage.id, souvenir.imageId), eq(networkImage.status, "ready")),
      )
      .where(and(eq(souvenir.shopId, shopId), eq(souvenir.active, true)))
      .orderBy(asc(souvenir.points), asc(souvenir.name));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      points: row.points,
      photo: row.imageId ? { url: networkPhotoUrl(row.imageId, "small"), alt: row.name } : null,
    }));
  }

  /**
   * A signed URL for a ready network image shown to guests (research R10): a photo of a business
   * in the network, or the photo of an active souvenir of such a shop. Anything else is not found.
   */
  async networkMediaUrl(imageId: string, variant: "small" | "large"): Promise<string> {
    const result = await this.db.execute<{
      variants: Record<string, { key: string; contentType?: string }>;
    }>(sql`
      SELECT i.variants
      FROM network_image i
      WHERE i.id = ${imageId}
        AND i.status = 'ready'
        AND (
          EXISTS (
            SELECT 1 FROM business b
            WHERE b.id = i.business_id AND b.status IN ('active', 'warned')
          )
          OR EXISTS (
            SELECT 1 FROM souvenir s
            JOIN business b ON b.id = s.shop_id
            WHERE s.image_id = i.id AND s.active AND b.status IN ('active', 'warned')
          )
        )`);
    const variants = result.rows[0]?.variants;
    const stored = variants?.[variant] ?? variants?.large;
    if (!stored) throw new ApiProblem(404, "not_found");
    return this.media.signedUrl(stored.key, stored.contentType ?? "image/webp");
  }

  /**
   * `benefits/me` (FR-017, FR-021 to FR-024): the session stay's code, even expired, its points and
   * whether a missing purchase can be reported. Never another stay's data.
   */
  async me(
    place: BenefitsPlace,
    stayRow: { id: string; checkInDate: string; checkoutDate: string },
    now = new Date(),
  ): Promise<GuestBenefitsMe> {
    const latest = await this.latestCodeOf(stayRow.id);
    const code: CodeState = latest
      ? this.codeState({ ...latest, ...stayRow, code: latest.code }, place.timeZone, now)
      : { state: "none" };
    if (!latest || latest.revokedAt) {
      return { code, points: { balance: 0, entries: [] }, canReport: false, businesses: [] };
    }
    const [entries, totals, reports, businesses] = await Promise.all([
      this.db
        .select({
          id: pointsEntry.id,
          source: pointsEntry.source,
          points: pointsEntry.points,
          createdAt: pointsEntry.createdAt,
        })
        .from(pointsEntry)
        .where(eq(pointsEntry.benefitCodeId, latest.id))
        .orderBy(desc(pointsEntry.createdAt), desc(pointsEntry.id))
        .limit(MAX_POINTS_ENTRIES),
      this.db
        .select({ balance: sql<number>`coalesce(sum(${pointsEntry.points}), 0)::int` })
        .from(pointsEntry)
        .where(eq(pointsEntry.benefitCodeId, latest.id)),
      this.reportCount(latest.id),
      place.zone ? this.zoneBusinessNames(place.zone.id) : Promise.resolve([]),
    ]);
    return {
      code,
      points: {
        balance: Number(totals[0]?.balance ?? 0),
        entries: entries.map((entry) => ({
          id: entry.id,
          kind: entry.source,
          points: entry.points,
          createdAt: entry.createdAt.toISOString(),
          businessName: null,
          amountCrc: null,
        })),
      },
      canReport: code.state === "active" && reports < MISSING_REPORTS_PER_CODE,
      businesses,
    };
  }

  async reportCount(benefitCodeId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(missingPurchaseReport)
      .where(eq(missingPurchaseReport.benefitCodeId, benefitCodeId));
    return Number(row?.n ?? 0);
  }

  /** The stay's latest code (live or revoked), for the stay link and the host. */
  async latestCodeOf(stayId: string) {
    const [row] = await this.db
      .select({
        id: benefitCode.id,
        code: benefitCode.code,
        extendedUntil: benefitCode.extendedUntil,
        revokedAt: benefitCode.revokedAt,
      })
      .from(benefitCode)
      .where(eq(benefitCode.stayId, stayId))
      .orderBy(desc(benefitCode.createdAt))
      .limit(1);
    return row;
  }
}

function byDistanceThenName(a: BenefitsBusinessCard, b: BenefitsBusinessCard): number {
  if (a.distanceMeters !== b.distanceMeters) {
    if (a.distanceMeters === null) return 1;
    if (b.distanceMeters === null) return -1;
    return a.distanceMeters - b.distanceMeters;
  }
  return a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id);
}

/** The written address in Costa Rica order (spec 026), or null without a distrito. */
function addressOf(row: NetworkBusinessRow): string | null {
  const match = row.district_code ? findCrDistrict(row.district_code) : undefined;
  if (!match) return null;
  return (
    printHouseAddress({
      addressLine1: row.address_line1,
      city: match.canton.name,
      region: match.province.name,
      postalCode: row.postal_code,
      districtCode: row.district_code,
    })?.copyLine ?? null
  );
}
