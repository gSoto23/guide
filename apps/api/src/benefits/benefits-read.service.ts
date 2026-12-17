import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type {
  BenefitsBusinessCard,
  BenefitsGroup,
  CodeState,
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestBenefitsMe,
  GuestBenefitsQuery,
  GuestPhoto,
} from "@guidesk/contracts";
import {
  benefitCode,
  business,
  missingPurchaseReport,
  networkImage,
  pointsEntry,
  property,
  purchase,
  redemption,
  souvenir,
  stay,
  zone,
  type DbHandle,
  type Transaction,
} from "@guidesk/db";
import {
  addDays,
  benefitCodeValidity,
  boundingBox,
  businessTimeZone,
  nextBenefitsRadius,
  formatPercentBp,
  isOpenNow,
  MISSING_REPORTS_PER_CODE,
  stayForPropertyLink,
  summarizeHours,
  type BusinessHours,
  type GuideLanguage,
  type Pin,
  mapLinks,
} from "@guidesk/domain";
import { findCrDistrict, printHouseAddress } from "@guidesk/domain/cr-divisions";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { qrData } from "./qr.js";

/**
 * A property's place for Benefits (spec 028 FR-008, FR-009): its pin, its country and the zone its
 * pin gives. Guests see businesses by distance from the pin within the country; the zone is only
 * for the code prefix and the host's property page.
 */
export interface BenefitsPlace {
  workspaceId: string;
  propertyId: string;
  /** The property's zone, or `America/Costa_Rica` when unset (research R4). */
  timeZone: string;
  checkoutTime: string | null;
  pin: Pin | null;
  /** ISO 3166-1 alpha-2, or null when the address has no country. */
  country: string | null;
  zone: { id: string; name: string } | null;
  /** A demo workspace's house: its guests see only demo businesses (spec 031b Q1, FR-003). */
  demo: boolean;
}

/** A place guests can see Benefits from: a pin and a country. */
type ListedPlace = BenefitsPlace & { pin: Pin; country: string };

const isListed = (place: BenefitsPlace): place is ListedPlace =>
  place.pin !== null && place.country !== null;

type Category = "food" | "tours" | "souvenirs";
const CATEGORY_ORDER: readonly Category[] = ["food", "tours", "souvenirs"];
/** FR-011b: under «Todos», six per category; in one category, pages of 24. */
const PER_CATEGORY = 6;
const PER_PAGE = 24;
/** FR-023: the missing-purchase sheet offers the nearest 100. */
const SHEET_BUSINESSES = 100;

/** A business in the network with its current offer (spec 027 FR-018). */
type NetworkBusinessRow = {
  id: string;
  name: string;
  category: Category;
  latitude: number | null;
  longitude: number | null;
  /** Metres from the house's pin; null without the business's pin. */
  distance_m: number | null;
  district_code: string | null;
  address_line1: string | null;
  postal_code: string | null;
  hours: BusinessHours;
  instagram_url: string | null;
  tiktok_url: string | null;
  guest_discount_bp: number;
  condition_es: string;
  condition_en: string | null;
  booking_enabled: boolean;
  demo: boolean;
  booking_asks_time: boolean;
  booking_asks_party: boolean;
};

export interface StayCodeRow {
  code: string;
  checkInDate: string;
  checkoutDate: string;
  extendedUntil: string | null;
  revokedAt: Date | null;
}

/** The time zone of a property that has none, for Benefits days (FR-003). */
export const BENEFITS_TIME_ZONE = "America/Costa_Rica";
const MAX_GUEST_PHOTOS = 6;

/**
 * Where a read runs: the system handle for guests, or the member's RLS transaction for the host's
 * pages (spec 028 FR-026), so the same query serves both without leaving RLS for host data.
 */
type Reader = Pick<Transaction, "select">;
/** Points entries returned to the stay link, newest first (contracts/api.md). */
const MAX_POINTS_ENTRIES = 100;

const todayIn = (timeZone: string, now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);

/** The guest network media route for one image (research R10). */
const networkPhotoUrl = (imageId: string, variant: "small" | "large") =>
  `/api/v1/guest/media/network/${imageId}/${variant}`;

/** A network photo's two variants and the large one's size (spec 036b FR-013). */
const photoOf = (imageId: string, width: number | null, height: number | null) => ({
  url: networkPhotoUrl(imageId, "large"),
  smallUrl: networkPhotoUrl(imageId, "small"),
  width,
  height,
});

/**
 * Spec 028 guest reads (research R8 to R11, R16), in the system context: every query is scoped by
 * the property resolved from the guide link and by its country, never by client input beyond the
 * distance, category and page chips.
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
    const place = await this.findPlace(workspaceId, propertyId);
    if (!place) throw new ApiProblem(404, "not_found");
    return place;
  }

  /** The property's place, or undefined when it is not in that workspace (or RLS hides it). */
  async findPlace(
    workspaceId: string,
    propertyId: string,
    reader: Reader = this.db,
  ): Promise<BenefitsPlace | undefined> {
    const [row] = await reader
      .select({
        timeZone: property.timeZone,
        checkoutTime: property.checkoutTime,
        latitude: property.latitude,
        longitude: property.longitude,
        country: property.country,
        zoneId: zone.id,
        zoneName: zone.name,
        demo: sql<boolean>`coalesce((SELECT w.demo FROM workspace w WHERE w.id = ${property.workspaceId}), false)`,
      })
      .from(property)
      .leftJoin(zone, eq(zone.id, property.zoneId))
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .limit(1);
    if (!row) return undefined;
    const country = row.country?.trim().toUpperCase() ?? "";
    return {
      workspaceId,
      propertyId,
      timeZone: row.timeZone ?? BENEFITS_TIME_ZONE,
      checkoutTime: row.checkoutTime,
      pin:
        row.latitude !== null && row.longitude !== null
          ? { latitude: row.latitude, longitude: row.longitude }
          : null,
      country: /^[A-Z]{2}$/.test(country) ? country : null,
      zone: row.zoneId && row.zoneName ? { id: row.zoneId, name: row.zoneName } : null,
      demo: Boolean(row.demo),
    };
  }

  /**
   * `GuestGuide.benefits` (FR-009, Q12): null without a pin or a country, or when no business in
   * the house's country is in the network with a current offer.
   */
  async guideSummary(
    workspaceId: string,
    propertyId: string,
    now = new Date(),
  ): Promise<{ propertyLinkCode: CodeState } | null> {
    const place = await this.placeOf(workspaceId, propertyId);
    if (!(await this.cardShows(place))) return null;
    return { propertyLinkCode: await this.propertyLinkCode(place, now) };
  }

  /** Spec 032c R2: whether the guest page shows the Benefits card, which the preview mirrors. */
  async showsCard(workspaceId: string, propertyId: string): Promise<boolean> {
    return this.cardShows(await this.placeOf(workspaceId, propertyId));
  }

  /** Listed, in a country with offers (Q12). */
  private async cardShows(place: BenefitsPlace): Promise<boolean> {
    return isListed(place) && (await this.countryHasOffers(place));
  }

  /**
   * G4 (FR-011 to FR-013): the network's businesses with a current offer within the chosen
   * distance of the house's pin (or in its whole country), nearest first, grouped by category.
   */
  async list(
    workspaceId: string,
    propertyId: string,
    lang: GuideLanguage,
    query: GuestBenefitsQuery,
    now = new Date(),
  ): Promise<GuestBenefits> {
    const place = await this.placeOf(workspaceId, propertyId);
    if (!isListed(place)) throw new ApiProblem(404, "not_found");
    const category = query.category ?? null;
    const page = category ? query.page : 1;
    const rows = await this.networkBusinesses(place, {
      radiusKm: query.scope === "country" ? null : query.scope,
      category,
      ...(category
        ? { fromRank: (page - 1) * PER_PAGE + 1, toRank: page * PER_PAGE }
        : { fromRank: 1, toRank: PER_CATEGORY }),
    });
    // Q12: no Benefits at all when the country has none; an empty scope is only asked then.
    if (rows.length === 0 && !(await this.countryHasOffers(place))) {
      throw new ApiProblem(404, "not_found");
    }
    const photos = await this.photosOf(rows.map((row) => row.id));
    const groups: BenefitsGroup[] = [];
    for (const name of CATEGORY_ORDER) {
      const inCategory = rows.filter((row) => row.category === name);
      if (inCategory.length === 0) continue;
      groups.push({
        category: name,
        total: Number(inCategory[0]!.total),
        businesses: inCategory.map((row) => {
          const first = photos.get(row.id)?.[0];
          return { ...this.cardOf(row, lang), photo: first ? { ...first, alt: row.name } : null };
        }),
      });
    }
    return {
      propertyLinkCode: await this.propertyLinkCode(place, now),
      scope: query.scope,
      category,
      groups,
      page,
      hasMore: category !== null && (groups[0]?.total ?? 0) > page * PER_PAGE,
      nextRadius: query.scope === "country" ? null : nextBenefitsRadius(query.scope),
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
    if (!isListed(place)) throw new ApiProblem(404, "not_found");
    const [row] = await this.networkBusinesses(place, { businessId });
    if (!row) throw new ApiProblem(404, "not_found");
    const photos = ((await this.photosOf([row.id])).get(row.id) ?? []).map((photo) => ({
      ...photo,
      alt: row.name,
    }));
    const pin =
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null;
    const printed = printedAddressOf(row);
    const address = printed?.copyLine ?? null;
    const map = mapLinks(pin, address, row.name);
    return {
      ...this.cardOf(row, lang),
      photos,
      openNow: isOpenNow(row.hours, place.timeZone, now),
      hours: row.hours,
      hoursSummary: summarizeHours(row.hours, place.timeZone, now),
      address,
      addressLines: printed ? printed.printed.split("\n") : [],
      pin,
      map,
      links: {
        instagram: row.instagram_url,
        tiktok: row.tiktok_url,
        directions: map?.googleUrl ?? null,
      },
      souvenirs: row.category === "souvenirs" ? await this.souvenirsOf(row.id) : null,
      propertyLinkCode: await this.propertyLinkCode(place, now),
      // The query already leaves out businesses that are `out` (spec 030 FR-001).
      booking: row.booking_enabled
        ? {
            asksTime: row.booking_asks_time,
            asksParty: row.booking_asks_party,
            timeZone: businessTimeZone(place.country),
            demo: row.demo,
          }
        : null,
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
  async currentStay(place: BenefitsPlace, now: Date, reader: Reader = this.db) {
    const today = todayIn(place.timeZone, now);
    const stays = await reader
      .select({
        id: stay.id,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
        checkoutTime: stay.checkoutTime,
        channel: stay.channel,
        guestCount: stay.guestCount,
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
    return { ...current, code: await this.liveCodeOf(current.id, reader) };
  }

  async liveCodeOf(
    stayId: string,
    reader: Reader = this.db,
  ): Promise<{ id: string; code: string; extendedUntil: string | null } | undefined> {
    const [row] = await reader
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

  /** What the QR opens: the provider panel turns `/v/{code}` into its validation (spec 029). */
  verifyUrl(code: string): string {
    return new URL(`/v/${code}`, this.config.PORTAL_URL).toString();
  }

  /**
   * In-network businesses of the house's country with a current offer (FR-009, FR-011a, FR-011b,
   * FR-013, research R16), ranked per category by distance from the house's pin; businesses
   * without a pin come last. With a radius, an indexed box on (country, latitude, longitude) comes
   * before the exact distance, and businesses without a pin are left out. `fromRank`/`toRank`
   * bound each category's ranks; `total` counts the category's businesses in the scope.
   */
  async networkBusinesses(
    place: ListedPlace,
    options: {
      radiusKm?: number | null;
      category?: Category | null;
      businessId?: string;
      fromRank?: number;
      toRank?: number;
      /** Ranks across categories instead of within each (the missing-purchase sheet). */
      overall?: boolean;
    } = {},
  ): Promise<(NetworkBusinessRow & { total: number })[]> {
    const { latitude, longitude } = place.pin;
    const box = options.radiusKm ? boundingBox(place.pin, options.radiusKm) : null;
    const partition = options.overall ? sql`` : sql`PARTITION BY c.category`;
    const result = await this.db.execute<NetworkBusinessRow & { total: number }>(sql`
      WITH candidates AS (
        SELECT b.id, b.name, b.category, b.latitude, b.longitude, b.district_code, b.address_line1,
               b.postal_code, b.hours, b.instagram_url, b.tiktok_url,
               b.booking_enabled, b.booking_asks_time, b.booking_asks_party, b.demo,
               o.guest_discount_bp, o.condition_es, o.condition_en,
               CASE WHEN b.latitude IS NOT NULL AND b.longitude IS NOT NULL
                 THEN round(geo_distance_m(${latitude}, ${longitude}, b.latitude, b.longitude))
               END AS distance_m
        FROM business b
        JOIN LATERAL (
          SELECT bo.guest_discount_bp, bo.condition_es, bo.condition_en
          FROM business_offer bo
          WHERE bo.business_id = b.id AND bo.valid_from <= now()
          ORDER BY bo.valid_from DESC
          LIMIT 1
        ) o ON true
        WHERE b.status IN ('active', 'warned')
          AND b.country = ${place.country}
          AND b.demo = ${place.demo}
          ${options.category ? sql`AND b.category = ${options.category}` : sql``}
          ${options.businessId ? sql`AND b.id = ${options.businessId}` : sql``}
          ${
            box
              ? sql`AND b.latitude BETWEEN ${box.minLatitude} AND ${box.maxLatitude}
                    AND b.longitude BETWEEN ${box.minLongitude} AND ${box.maxLongitude}`
              : sql``
          }
      ), scoped AS (
        SELECT * FROM candidates
        ${options.radiusKm ? sql`WHERE distance_m <= ${options.radiusKm * 1000}` : sql``}
      ), ranked AS (
        SELECT c.*,
               row_number() OVER (${partition} ORDER BY c.distance_m NULLS LAST, c.name, c.id) AS rank,
               count(*) OVER (${partition}) AS total
        FROM scoped c
      )
      SELECT * FROM ranked
      WHERE rank BETWEEN ${options.fromRank ?? 1} AND ${options.toRank ?? 1_000_000}
      ORDER BY array_position(ARRAY['food', 'tours', 'souvenirs'], category), rank`);
    return result.rows.map((row) => ({
      ...row,
      distance_m: row.distance_m === null ? null : Number(row.distance_m),
      total: Number(row.total),
    }));
  }

  /** FR-023: the missing-purchase sheet, the nearest network businesses in the house's country. */
  async sheetBusinesses(place: BenefitsPlace): Promise<{ id: string; name: string }[]> {
    if (!isListed(place)) return [];
    const rows = await this.networkBusinesses(place, { overall: true, toRank: SHEET_BUSINESSES });
    return rows.map((row) => ({ id: row.id, name: row.name }));
  }

  /** FR-023: whether a business can be reported from this house (in its country's network). */
  async isReportable(place: BenefitsPlace, businessId: string): Promise<boolean> {
    if (!isListed(place)) return false;
    return (await this.networkBusinesses(place, { businessId })).length > 0;
  }

  /** Whether the house's country has businesses of its kind (demo or real) with an offer. */
  private async countryHasOffers(place: ListedPlace): Promise<boolean> {
    const result = await this.db.execute<{ found: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM business b
        WHERE b.status IN ('active', 'warned')
          AND b.country = ${place.country}
          AND b.demo = ${place.demo}
          AND EXISTS (
            SELECT 1 FROM business_offer bo WHERE bo.business_id = b.id AND bo.valid_from <= now()
          )
      ) AS found`);
    return Boolean(result.rows[0]?.found);
  }

  private cardOf(
    row: NetworkBusinessRow,
    lang: GuideLanguage,
  ): Omit<BenefitsBusinessCard, "photo"> {
    const percent = formatPercentBp(row.guest_discount_bp, lang);
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      offer: {
        text: lang === "en" ? `${percent} off` : `${percent} de descuento`,
        condition: (lang === "en" ? row.condition_en : null) ?? row.condition_es,
      },
      distanceMeters: row.distance_m,
    };
  }

  /** Ready photos per business, in order (at most six each). */
  /** Spec 036b FR-013: both variants and the large one's stored size, so pages pick by width. */
  private async photosOf(businessIds: readonly string[]): Promise<Map<string, GuestPhoto[]>> {
    const byBusiness = new Map<string, GuestPhoto[]>();
    if (businessIds.length === 0) return byBusiness;
    const rows = await this.db
      .select({
        id: networkImage.id,
        businessId: networkImage.businessId,
        width: networkImage.width,
        height: networkImage.height,
      })
      .from(networkImage)
      .where(
        and(inArray(networkImage.businessId, [...businessIds]), eq(networkImage.status, "ready")),
      )
      .orderBy(asc(networkImage.position), asc(networkImage.createdAt));
    for (const row of rows) {
      if (!row.businessId) continue;
      const list = byBusiness.get(row.businessId) ?? [];
      if (list.length < MAX_GUEST_PHOTOS) {
        list.push({ ...photoOf(row.id, row.width, row.height), alt: "" });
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
        imageWidth: networkImage.width,
        imageHeight: networkImage.height,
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
      photo: row.imageId
        ? { ...photoOf(row.imageId, row.imageWidth, row.imageHeight), alt: row.name }
        : null,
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
      // Spec 029 (FR-038): the business and the purchase's total; a correction names the business.
      this.db
        .select({
          id: pointsEntry.id,
          source: pointsEntry.source,
          points: pointsEntry.points,
          createdAt: pointsEntry.createdAt,
          businessName: business.name,
          totalCrc: purchase.totalCrc,
        })
        .from(pointsEntry)
        .leftJoin(purchase, eq(purchase.id, pointsEntry.purchaseId))
        .leftJoin(redemption, eq(redemption.id, pointsEntry.redemptionId))
        .leftJoin(
          business,
          eq(business.id, sql`coalesce(${purchase.businessId}, ${redemption.businessId})`),
        )
        .where(eq(pointsEntry.benefitCodeId, latest.id))
        .orderBy(desc(pointsEntry.createdAt), desc(pointsEntry.id))
        .limit(MAX_POINTS_ENTRIES),
      this.db
        .select({ balance: sql<number>`coalesce(sum(${pointsEntry.points}), 0)::int` })
        .from(pointsEntry)
        .where(eq(pointsEntry.benefitCodeId, latest.id)),
      this.reportCount(latest.id),
      this.sheetBusinesses(place),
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
          businessName: entry.businessName,
          amountCrc: entry.source === "purchase" ? entry.totalCrc : null,
        })),
      },
      canReport: code.state === "active" && reports < MISSING_REPORTS_PER_CODE,
      businesses,
    };
  }

  async reportCount(benefitCodeId: string, reader: Reader = this.db): Promise<number> {
    const [row] = await reader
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

/** The written address in Costa Rica order (spec 026), or null without a distrito. */
function printedAddressOf(row: NetworkBusinessRow): ReturnType<typeof printHouseAddress> {
  const match = row.district_code ? findCrDistrict(row.district_code) : undefined;
  if (!match) return null;
  return printHouseAddress({
    addressLine1: row.address_line1,
    city: match.canton.name,
    region: match.province.name,
    postalCode: row.postal_code,
    districtCode: row.district_code,
  });
}
