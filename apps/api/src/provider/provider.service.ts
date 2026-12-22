import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, lte, or, sql } from "drizzle-orm";
import type {
  ProviderAccess as ProviderAccessView,
  ProviderBusiness,
  ProviderMe,
  ProviderOffer,
} from "@guidesk/contracts";
import { booking, business, businessOffer, souvenir, zone } from "@guidesk/db";
import { businessTimeZone } from "@guidesk/domain";
import { bookingListConditions } from "../bookings/lists.js";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { RequestDb } from "../database/request-db.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import type { ProviderCaller } from "./caller.js";
import { ProviderLimitsService } from "./limits.service.js";

interface TouchRow extends Record<string, unknown> {
  access_id: string;
  business_id: string;
  business_name: string;
  category: ProviderAccessView["category"];
  zone_name: string | null;
  country: string;
  role: ProviderAccessView["role"];
  business_status: ProviderAccessView["businessStatus"];
  welcomed: boolean;
  activated: boolean;
}

type OfferRow = typeof businessOffer.$inferSelect;

/**
 * The offer as a business sees it (contracts/provider-api.md): no commission rate (founder
 * decision, 2026-12-10).
 */
export function offerView(row: OfferRow): ProviderOffer {
  return {
    guestDiscountBp: row.guestDiscountBp,
    conditionEs: row.conditionEs,
    conditionEn: row.conditionEn,
  };
}

/**
 * The caller's accesses and the chosen business (spec 029 US1: FR-003 to FR-007). Everything
 * runs in the request transaction, so RLS decides what the business sees.
 */
@Injectable()
export class ProviderService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly securityLog: SecurityLogService,
    private readonly limits: ProviderLimitsService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET /v1/provider/me`: activates pending accesses and stamps the visit (R2). */
  async me(person: { id: string; name: string; email: string }): Promise<ProviderMe> {
    const userId = person.id;
    const { rows } = await this.tx.execute<TouchRow>(sql`SELECT * FROM app_provider_touch()`);
    for (const row of rows.filter((candidate) => candidate.activated)) {
      // SEC-16: once the activation is saved; the business and role only, never the email.
      this.requestDb.afterCommit(() =>
        this.securityLog.record({
          type: "business_access.activated",
          outcome: "success",
          actorUserId: userId,
          targetType: "business_access",
          targetId: row.access_id,
          metadata: { businessId: row.business_id, role: row.role },
        }),
      );
    }
    return {
      accesses: rows.map((row) => ({
        accessId: row.access_id,
        businessId: row.business_id,
        businessName: row.business_name,
        category: row.category,
        zoneName: row.zone_name,
        country: row.country,
        role: row.role,
        businessStatus: row.business_status,
        welcomed: row.welcomed,
      })),
      // Spec 039: the frame names who is signed in; their own name and email only.
      person: { name: person.name, email: person.email },
      // The same Guidesk contact hosts write to about plans (feature 011).
      contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
    };
  }

  /** The offer in force now, or null (027 keeps versions; the latest started one applies). */
  async currentOffer(businessId: string): Promise<OfferRow | null> {
    const [row] = await this.tx
      .select()
      .from(businessOffer)
      .where(
        and(eq(businessOffer.businessId, businessId), lte(businessOffer.validFrom, new Date())),
      )
      .orderBy(desc(businessOffer.validFrom))
      .limit(1);
    return row ?? null;
  }

  /**
   * A redemption point (FR-030): a business in the «souvenirs» category with at least one active
   * souvenir. Admins decide which ones by giving them souvenirs (founder decision, 2026-12-10).
   */
  async isShop(businessId: string): Promise<boolean> {
    const [row] = await this.tx
      .select({ id: souvenir.id })
      .from(souvenir)
      .innerJoin(business, eq(business.id, souvenir.shopId))
      .where(
        and(
          eq(souvenir.shopId, businessId),
          eq(souvenir.active, true),
          eq(business.category, "souvenirs"),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  /** `GET /v1/provider/businesses/:businessId`. */
  async business(caller: ProviderCaller): Promise<ProviderBusiness> {
    const [row] = await this.tx
      .select({
        name: business.name,
        category: business.category,
        country: business.country,
        status: business.status,
        zoneName: zone.name,
        takesBookings: business.bookingEnabled,
      })
      .from(business)
      .leftJoin(zone, eq(zone.id, business.zoneId))
      .where(eq(business.id, caller.businessId))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    const [offer, isShop, lock, bookingsToAnswer, hasBookings] = await Promise.all([
      this.currentOffer(caller.businessId),
      this.isShop(caller.businessId),
      this.limits.lockOf(caller),
      this.bookingsToAnswer(caller.businessId),
      this.hasBookings(caller.businessId),
    ]);
    return {
      businessId: caller.businessId,
      name: row.name,
      category: row.category,
      zoneName: row.zoneName,
      country: row.country,
      status: row.status,
      role: caller.role,
      offer: offer && offerView(offer),
      isShop,
      lock,
      timeZone: businessTimeZone(row.country),
      takesBookings: row.takesBookings,
      bookingsToAnswer,
      hasBookings,
    };
  }

  /** Spec 030: the «Reservas» tab's count, pending bookings before their time. */
  async bookingsToAnswer(businessId: string): Promise<number> {
    const [row] = await this.tx
      .select({ count: sql<number>`count(*)::int` })
      .from(booking)
      .where(and(eq(booking.businessId, businessId), bookingListConditions(new Date()).answer));
    return row?.count ?? 0;
  }

  /**
   * Spec 039 review: «Reservas» lists a booking (to answer, upcoming or recently past), so the
   * panel keeps the tab after the business stops taking new bookings.
   */
  async hasBookings(businessId: string): Promise<boolean> {
    const lists = bookingListConditions(new Date());
    const [row] = await this.tx
      .select({ id: booking.id })
      .from(booking)
      .where(and(eq(booking.businessId, businessId), or(lists.answer, lists.upcoming, lists.past)))
      .limit(1);
    return Boolean(row);
  }

  /** «Empezar a validar»: the welcome shows once per access (FR-004). */
  async welcome(): Promise<void> {
    await this.tx.execute(sql`SELECT app_provider_welcome()`);
  }
}
