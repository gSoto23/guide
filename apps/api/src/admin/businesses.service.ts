import { Injectable } from "@nestjs/common";
import { and, asc, count, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import {
  ADMIN_LIST_MAX,
  type BusinessDetail,
  type BusinessHistoryEntry,
  type BusinessInput,
  type BusinessList,
  type OfferVersion,
} from "@guidesk/contracts";
import {
  adminAction,
  booking,
  business,
  businessAccess,
  businessOffer,
  souvenir,
  user,
  zone,
} from "@guidesk/db";
import { accessView } from "./access-view.js";
import {
  businessPaysBp,
  businessTimeZone,
  canChangeBusinessStatus,
  hoursProblems,
  missingBusinessData,
  normalizeBusinessLink,
  normalizePhone,
  offerTimeline,
  statusNeedsReason,
  type BusinessStatus,
} from "@guidesk/domain";
import { crPostalCode, findCrDistrict, printHouseAddress } from "@guidesk/domain/cr-divisions";
import { AssuranceService } from "../auth/assurance.service.js";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import { requireFreshPasskey } from "./admin.guard.js";
import { NetworkImagesService } from "./images.service.js";
import { onlyRow } from "./rows.js";

type BusinessRow = typeof business.$inferSelect;
type BusinessValues = Omit<
  typeof business.$inferInsert,
  "id" | "status" | "statusReason" | "statusChangedAt" | "revision" | "createdBy" | "createdAt"
>;

export interface StaffCaller {
  userId: string;
  sessionId: string;
}

/** The history a business's detail shows (contracts/api.md). */
const HISTORY_LIMIT = 20;

/** Today in Costa Rica, as YYYY-MM-DD. */
function todayInCostaRica(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(now);
}

/**
 * «Comercios y ofertas» (spec 027 US2, FR-013 to FR-021): the network's businesses, with their
 * written address and pin (026 rules), hours, links, booking settings and status. Every write is
 * checked against the row's revision and leaves one admin record.
 */
@Injectable()
export class BusinessesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly images: NetworkImagesService,
    private readonly assurance: AssuranceService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * Spec 035 FR-012 (D-03): the list and its counts read the same rows, real businesses only
   * unless «Incluir demo» is ticked; demo rows keep their label (spec 031b FR-022).
   */
  async list(status: "all" | BusinessStatus, includeDemo = false): Promise<BusinessList> {
    const real = includeDemo ? undefined : eq(business.demo, false);
    const totals = await this.tx
      .select({ status: business.status, n: count() })
      .from(business)
      .where(real)
      .groupBy(business.status);
    const counts = { all: 0, active: 0, warned: 0, out: 0 };
    for (const row of totals) {
      counts[row.status] = row.n;
      counts.all += row.n;
    }
    const rows = await this.tx
      .select({ row: business, zoneId: zone.id, zoneName: zone.name })
      .from(business)
      // Spec 028 FR-008: the zone the pin gives, set by the database.
      .leftJoin(zone, eq(zone.id, business.zoneId))
      .where(and(real, status === "all" ? undefined : eq(business.status, status)))
      .orderBy(asc(business.name), asc(business.id))
      .limit(ADMIN_LIST_MAX + 1);
    const shown = rows.slice(0, ADMIN_LIST_MAX);
    const ids = shown.map(({ row }) => row.id);
    const [ready, current] = await Promise.all([
      this.images.readyCounts(ids),
      this.withCurrentOffer(ids),
    ]);
    return {
      counts,
      items: shown.map(({ row, zoneId, zoneName }) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        zone: zoneId && zoneName ? { id: zoneId, name: zoneName } : null,
        status: row.status,
        missing: missingBusinessData({
          hasPin: row.latitude !== null,
          hasCurrentOffer: current.has(row.id),
          readyPhotos: ready.get(row.id) ?? 0,
        }),
        demo: row.demo,
      })),
      truncated: rows.length > ADMIN_LIST_MAX,
    };
  }

  async create(caller: StaffCaller, body: BusinessInput): Promise<BusinessDetail> {
    const values = await this.valuesOf(body);
    const row = onlyRow(
      await this.tx
        .insert(business)
        .values({ ...values, createdBy: caller.userId })
        .returning(),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "business.created",
      targetKind: "business",
      targetId: row.id,
      businessId: row.id,
      after: values,
    });
    return this.detail(row.id);
  }

  async update(
    caller: StaffCaller,
    businessId: string,
    body: BusinessInput & { revision: number },
  ): Promise<BusinessDetail> {
    const current = await this.lock(businessId, body.revision);
    const values = await this.valuesOf(body);
    if (current.category === "souvenirs" && values.category !== "souvenirs") {
      await this.refuseWithActiveSouvenirs(businessId);
    }
    await this.tx
      .update(business)
      .set({ ...values, revision: current.revision + 1 })
      .where(eq(business.id, businessId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "business.updated",
      targetKind: "business",
      targetId: businessId,
      businessId,
      before: this.valuesOfRow(current),
      after: values,
    });
    return this.detail(businessId);
  }

  /**
   * A redemption point stays a «souvenirs» business while it has an active souvenir (FR-030 of
   * spec 029): staff pause its souvenirs first, so a food or tours business never redeems.
   */
  private async refuseWithActiveSouvenirs(businessId: string): Promise<void> {
    const [active] = await this.tx
      .select({ id: souvenir.id })
      .from(souvenir)
      .where(and(eq(souvenir.shopId, businessId), eq(souvenir.active, true)))
      .limit(1);
    if (active) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { category: ["has_active_souvenirs"] },
      });
    }
  }

  async changeStatus(
    caller: StaffCaller,
    businessId: string,
    body: { to: BusinessStatus; reason?: string | null; revision: number },
  ): Promise<BusinessDetail> {
    // «Sacar de la red» also needs a passkey confirmation in the last 10 minutes (research R2);
    // the admin guard already checked that the session's last confirmation was a passkey.
    if (body.to === "out") await requireFreshPasskey(this.assurance, caller.sessionId);
    const current = await this.lock(businessId, body.revision);
    if (!canChangeBusinessStatus(current.status, body.to)) {
      throw new ApiProblem(409, "invalid_transition", "This status change isn't allowed.");
    }
    const reason = statusNeedsReason(body.to) ? (body.reason ?? null) : null;
    if (statusNeedsReason(body.to) && !reason) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { reason: ["required"] },
      });
    }
    await this.tx
      .update(business)
      .set({
        status: body.to,
        statusReason: reason,
        statusChangedAt: new Date(),
        revision: current.revision + 1,
      })
      .where(eq(business.id, businessId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "business.status_changed",
      targetKind: "business",
      targetId: businessId,
      businessId,
      before: { status: current.status, reason: current.statusReason },
      after: { status: body.to, reason },
    });
    return this.detail(businessId);
  }

  /** Puts the business's photos in this order (all of them, each once). */
  async orderPhotos(
    caller: StaffCaller,
    businessId: string,
    body: { order: string[]; revision: number },
  ): Promise<BusinessDetail> {
    const current = await this.lock(businessId, body.revision);
    const photos = await this.images.photosOf(businessId);
    const ids = new Set(photos.map((photo) => photo.id));
    if (
      body.order.length !== ids.size ||
      new Set(body.order).size !== body.order.length ||
      body.order.some((id) => !ids.has(id))
    ) {
      throw new ApiProblem(422, "validation_failed", "Send every photo once.", {
        fields: { order: ["mismatch"] },
      });
    }
    await this.images.reorder(businessId, body.order);
    await this.tx
      .update(business)
      .set({ revision: current.revision + 1 })
      .where(eq(business.id, businessId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "business.updated",
      targetKind: "business",
      targetId: businessId,
      businessId,
      before: { photos: photos.map((photo) => photo.id) },
      after: { photos: body.order },
    });
    return this.detail(businessId);
  }

  async detail(businessId: string): Promise<BusinessDetail> {
    const [found] = await this.tx
      .select({ row: business, zoneId: zone.id, zoneName: zone.name })
      .from(business)
      // Spec 028 FR-008: the zone the pin gives, set by the database.
      .leftJoin(zone, eq(zone.id, business.zoneId))
      .where(eq(business.id, businessId))
      .limit(1);
    if (!found) throw new ApiProblem(404, "not_found");
    const { row, zoneId, zoneName } = found;
    const [photos, offers, accesses, history, withoutPurchase] = await Promise.all([
      this.images.photosOf(businessId),
      this.offersOf(businessId),
      this.tx
        .select()
        .from(businessAccess)
        // Removed accesses stay for the purchases that name them (spec 029), unlisted.
        .where(and(eq(businessAccess.businessId, businessId), ne(businessAccess.status, "removed")))
        .orderBy(asc(businessAccess.createdAt), asc(businessAccess.email)),
      this.historyOf(businessId),
      this.confirmedWithoutPurchaseThisMonth(businessId, businessTimeZone(row.country)),
    ]);
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      zone: zoneId && zoneName ? { id: zoneId, name: zoneName } : null,
      addressText: this.addressTextOf(row),
      contractSignedOn: row.contractSignedOn,
      address: row.districtCode
        ? { districtCode: row.districtCode, line1: row.addressLine1, postalCode: row.postalCode }
        : null,
      pin:
        row.latitude !== null && row.longitude !== null
          ? { latitude: row.latitude, longitude: row.longitude }
          : null,
      hours: row.hours,
      links: { instagram: row.instagramUrl, tiktok: row.tiktokUrl, website: row.websiteUrl },
      booking: {
        enabled: row.bookingEnabled,
        whatsapp: row.bookingWhatsapp,
        asksTime: row.bookingAsksTime,
        asksParty: row.bookingAsksParty,
        confirmedWithoutPurchaseThisMonth: withoutPurchase,
      },
      status: row.status,
      statusReason: row.statusReason,
      statusChangedAt: row.statusChangedAt.toISOString(),
      demo: row.demo,
      revision: row.revision,
      missing: missingBusinessData({
        hasPin: row.latitude !== null,
        hasCurrentOffer: offers.some((offer) => offer.state === "current"),
        readyPhotos: photos.filter((photo) => photo.status === "ready").length,
      }),
      photos,
      offers,
      accesses: accesses.map((access) => accessView(access, row.status === "out")),
      history,
    };
  }

  /**
   * Spec 030 R4 (data model, audit signal): confirmed or no-show bookings with no purchase whose
   * time passed since the start of this month in the business's zone.
   */
  private async confirmedWithoutPurchaseThisMonth(
    businessId: string,
    timeZone: string,
  ): Promise<number> {
    const [row] = await this.tx
      .select({ total: count() })
      .from(booking)
      .where(
        and(
          eq(booking.businessId, businessId),
          inArray(booking.status, ["confirmed", "no_show"]),
          sql`${booking.purchaseId} IS NULL`,
          lte(booking.overAt, sql`now()`),
          sql`${booking.overAt} >= date_trunc('month', now() AT TIME ZONE ${timeZone}) AT TIME ZONE ${timeZone}`,
        ),
      );
    return row?.total ?? 0;
  }

  /**
   * The row, locked; with a revision, only when it is current (audit S2: lock, then compare).
   * Offers and accesses lock without one: they check their own state.
   */
  async lock(businessId: string, revision?: number): Promise<BusinessRow> {
    const [row] = await this.tx
      .select()
      .from(business)
      .where(eq(business.id, businessId))
      .for("update");
    if (!row) throw new ApiProblem(404, "not_found");
    if (revision !== undefined && row.revision !== revision) {
      throw new ApiProblem(409, "version_conflict");
    }
    return row;
  }

  /**
   * The database's clock now (`clock_timestamp()`, not the transaction start). Offers start at it
   * and the immutability trigger uses it, so they are read against it too: the API's clock may
   * differ by a few milliseconds, and a transaction may have waited for a lock.
   */
  async dbNow(): Promise<Date> {
    const result = await this.tx.execute<{ now: Date | string }>(
      sql`SELECT clock_timestamp() AS now`,
    );
    const [row] = result.rows;
    if (!row) throw new Error("SELECT now() returned no row");
    return new Date(row.now);
  }

  /** Every version of the business's offer, newest first, with its state at `now` (the database's). */
  async offersOf(businessId: string, now?: Date): Promise<OfferVersion[]> {
    const at = now ?? (await this.dbNow());
    const rows = await this.tx
      .select()
      .from(businessOffer)
      .where(eq(businessOffer.businessId, businessId));
    return offerTimeline(rows, at).map((offer) => ({
      id: offer.id,
      guestDiscountBp: offer.guestDiscountBp,
      guideskCommissionBp: offer.guideskCommissionBp,
      hostCommissionBp: offer.hostCommissionBp,
      businessPaysBp: businessPaysBp(offer),
      conditionEs: offer.conditionEs,
      conditionEn: offer.conditionEn,
      validFrom: offer.validFrom.toISOString(),
      validTo: offer.validTo?.toISOString() ?? null,
      state: offer.state,
    }));
  }

  /** The businesses among `ids` with an offer in force now. */
  private async withCurrentOffer(ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.tx
      .selectDistinct({ businessId: businessOffer.businessId })
      .from(businessOffer)
      .where(
        and(
          inArray(businessOffer.businessId, [...ids]),
          lte(businessOffer.validFrom, sql`clock_timestamp()`),
        ),
      );
    return new Set(rows.map((row) => row.businessId));
  }

  private async historyOf(businessId: string): Promise<BusinessHistoryEntry[]> {
    const rows = await this.tx
      .select({
        action: adminAction.action,
        at: adminAction.createdAt,
        after: adminAction.after,
        staffName: user.name,
      })
      .from(adminAction)
      .leftJoin(user, eq(user.id, adminAction.staffUserId))
      .where(eq(adminAction.businessId, businessId))
      .orderBy(desc(adminAction.createdAt), desc(adminAction.id))
      .limit(HISTORY_LIMIT);
    return rows.map((row) => {
      const entry: BusinessHistoryEntry = {
        action: row.action,
        at: row.at.toISOString(),
        staffName: row.staffName ?? null,
      };
      if (row.action === "business.status_changed") {
        const after = (row.after ?? {}) as { status?: BusinessStatus; reason?: string | null };
        entry.status = after.status;
        entry.reason = after.reason ?? null;
      }
      return entry;
    });
  }

  /** The columns a form writes, checked with the rules that need more than the schema. */
  private async valuesOf(body: BusinessInput): Promise<BusinessValues> {
    const fields: Record<string, string[]> = {};
    if (body.contractSignedOn && body.contractSignedOn > todayInCostaRica()) {
      fields.contractSignedOn = ["in_future"];
    }
    for (const [day, problem] of Object.entries(hoursProblems(body.hours))) {
      fields[`hours.${day}`] = [problem];
    }
    const links: Record<"instagram" | "tiktok" | "website", string | null> = {
      instagram: null,
      tiktok: null,
      website: null,
    };
    for (const kind of ["instagram", "tiktok", "website"] as const) {
      const input = body.links[kind];
      if (!input) continue;
      links[kind] = normalizeBusinessLink(kind, input);
      if (!links[kind]) fields[`links.${kind}`] = ["invalid_link"];
    }
    const whatsapp = body.booking.whatsapp ? normalizePhone(body.booking.whatsapp) : null;
    if (body.booking.whatsapp && !whatsapp) fields["booking.whatsapp"] = ["invalid_phone"];
    else if (body.booking.enabled && !whatsapp) fields["booking.whatsapp"] = ["required"];
    const address = body.address;
    if (address && !findCrDistrict(address.districtCode)) {
      fields["address.districtCode"] = ["unknown_district"];
    }
    if (Object.keys(fields).length > 0) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
    }
    return {
      name: body.name,
      category: body.category,
      contractSignedOn: body.contractSignedOn,
      districtCode: address?.districtCode ?? null,
      addressLine1: address?.line1 ?? null,
      postalCode: address
        ? (address.postalCode ?? crPostalCode(address.districtCode) ?? null)
        : null,
      latitude: body.pin?.latitude ?? null,
      longitude: body.pin?.longitude ?? null,
      hours: body.hours,
      instagramUrl: links.instagram,
      tiktokUrl: links.tiktok,
      websiteUrl: links.website,
      bookingEnabled: body.booking.enabled,
      bookingWhatsapp: whatsapp,
      bookingAsksTime: body.booking.asksTime,
      bookingAsksParty: body.booking.asksParty,
    };
  }

  private addressTextOf(row: BusinessRow): string | null {
    const match = row.districtCode ? findCrDistrict(row.districtCode) : undefined;
    if (!match) return null;
    return (
      printHouseAddress({
        addressLine1: row.addressLine1,
        city: match.canton.name,
        region: match.province.name,
        postalCode: row.postalCode,
        districtCode: row.districtCode,
      })?.copyLine ?? null
    );
  }

  private valuesOfRow(row: BusinessRow): BusinessValues {
    return {
      name: row.name,
      category: row.category,
      contractSignedOn: row.contractSignedOn,
      districtCode: row.districtCode,
      addressLine1: row.addressLine1,
      postalCode: row.postalCode,
      latitude: row.latitude,
      longitude: row.longitude,
      hours: row.hours,
      instagramUrl: row.instagramUrl,
      tiktokUrl: row.tiktokUrl,
      websiteUrl: row.websiteUrl,
      bookingEnabled: row.bookingEnabled,
      bookingWhatsapp: row.bookingWhatsapp,
      bookingAsksTime: row.bookingAsksTime,
      bookingAsksParty: row.bookingAsksParty,
    };
  }
}
