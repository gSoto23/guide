import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { ProviderOffer, ProviderValidationView } from "@guidesk/contracts";
import {
  booking,
  businessOffer,
  codeValidation,
  invoicePhoto,
  purchase,
  redemption,
} from "@guidesk/db";
import {
  businessTimeZone,
  isRegistrableResult,
  normaliseCodeInput,
  REGISTRABLE_RESULTS,
  REGISTRATION_WINDOW_MS,
  registrableUntil,
  todayIn,
  typedCodeForAudit,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { ProviderCaller } from "./caller.js";
import { ProviderCodesService, type CodeFacts, type CodeOutcome } from "./codes.service.js";
import { ProviderLimitsService } from "./limits.service.js";
import { offerView } from "./provider.service.js";
import { purchaseView } from "./views.js";

type ValidationRow = typeof codeValidation.$inferSelect;
type TiedBooking = NonNullable<ProviderValidationView["booking"]>;

const clockOf = (value: string | null): string | null => (value ? value.slice(0, 5) : null);

/** What a validation needs about the business, read in one query under RLS. */
export interface BusinessContext {
  status: "active" | "warned" | "out";
  country: string;
  zonePrefix: string | null;
  offer: (ProviderOffer & { id: string }) | null;
  isShop: boolean;
}

interface ContextRow extends Record<string, unknown> {
  status: BusinessContext["status"];
  country: string;
  code_prefix: string | null;
  offer_id: string | null;
  guest_discount_bp: number | null;
  condition_es: string | null;
  condition_en: string | null;
  is_shop: boolean;
}

/**
 * Validar (spec 029 US2: FR-009 to FR-014). Every attempt is a `code_validation` row in the
 * request transaction; the answer names no guest, house, link or contact (AC-SEC-011).
 */
@Injectable()
export class ProviderValidationsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly codes: ProviderCodesService,
    private readonly limits: ProviderLimitsService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async context(businessId: string): Promise<BusinessContext> {
    const { rows } = await this.tx.execute<ContextRow>(sql`
      SELECT b.status, b.country::text AS country, z.code_prefix, o.id AS offer_id,
        o.guest_discount_bp, o.condition_es, o.condition_en,
        (b.category = 'souvenirs'
          AND EXISTS (SELECT 1 FROM souvenir s WHERE s.shop_id = b.id AND s.active)) AS is_shop
      FROM business b
      LEFT JOIN zone z ON z.id = b.zone_id
      LEFT JOIN LATERAL (
        SELECT * FROM business_offer bo
        WHERE bo.business_id = b.id AND bo.valid_from <= now()
        ORDER BY bo.valid_from DESC LIMIT 1
      ) o ON true
      WHERE b.id = ${businessId}
    `);
    const row = rows[0];
    if (!row) throw new ApiProblem(404, "not_found");
    return {
      status: row.status,
      country: row.country,
      zonePrefix: row.code_prefix,
      offer: row.offer_id
        ? {
            id: row.offer_id,
            guestDiscountBp: Number(row.guest_discount_bp),
            conditionEs: row.condition_es ?? "",
            conditionEn: row.condition_en,
          }
        : null,
      isShop: row.is_shop,
    };
  }

  /** `POST …/validations` (contracts/provider-api.md). */
  async validate(caller: ProviderCaller, input: string): Promise<ProviderValidationView> {
    const context = await this.context(caller.businessId);
    if (context.status === "out") throw new ApiProblem(409, "business_out");
    await this.limits.beforeValidation(caller);
    const now = new Date();
    const code = normaliseCodeInput(input, { prefix: context.zonePrefix ?? context.country });
    const facts = code ? await this.codes.lookup(code) : null;
    if (!facts) {
      const [row] = await this.tx
        .insert(codeValidation)
        .values({
          businessId: caller.businessId,
          businessAccessId: caller.accessId,
          typedCode: typedCodeForAudit(input),
          result: "unknown",
        })
        .returning();
      await this.limits.afterUnknown(caller, now);
      return this.viewOf(row!, caller, context, null, null, null, true);
    }
    const outcome = this.codes.outcome(facts, context.country, now);
    const tied =
      outcome.result === "valid" ? await this.bookingToday(caller, context, facts, now) : null;
    const [row] = await this.tx
      .insert(codeValidation)
      .values({
        businessId: caller.businessId,
        businessAccessId: caller.accessId,
        benefitCodeId: facts.benefitCodeId,
        workspaceId: facts.workspaceId,
        code: facts.code,
        result: outcome.result,
        offerId: outcome.result === "valid" ? (context.offer?.id ?? null) : null,
        bookingId: tied?.bookingId ?? null,
      })
      .returning();
    return this.viewOf(row!, caller, context, facts, outcome, context.offer, true);
  }

  /**
   * «Vinieron: registrar» (spec 030 US4, research D8): a validation of a past booking's code at its
   * business, tied to the booking, for the purchase form. An ended code records the `booking`
   * result (R2; the caller keeps to the 24-hour window); any other code that isn't valid answers
   * 409 `code_ended`. A validation already made for the booking that can still be registered is
   * answered again, so a second tap makes no second row.
   */
  async forBooking(
    caller: ProviderCaller,
    tied: { bookingId: string; code: string },
    now: Date,
  ): Promise<string> {
    const [open] = await this.tx
      .select({ id: codeValidation.id })
      .from(codeValidation)
      .where(
        and(
          eq(codeValidation.businessId, caller.businessId),
          eq(codeValidation.bookingId, tied.bookingId),
          inArray(codeValidation.result, [...REGISTRABLE_RESULTS]),
          gt(codeValidation.createdAt, new Date(now.getTime() - REGISTRATION_WINDOW_MS)),
          sql`NOT EXISTS (SELECT 1 FROM purchase p WHERE p.validation_id = ${codeValidation.id}
            AND p.cancelled_at IS NULL)`,
        ),
      )
      .orderBy(desc(codeValidation.createdAt))
      .limit(1);
    if (open) return open.id;
    const context = await this.context(caller.businessId);
    const facts = await this.codes.lookup(tied.code);
    const outcome = facts ? this.codes.outcome(facts, context.country, now) : null;
    const result =
      outcome?.result === "valid" ? "valid" : outcome?.result === "expired" ? "booking" : null;
    if (!facts || !result) throw new ApiProblem(409, "code_ended");
    const [row] = await this.tx
      .insert(codeValidation)
      .values({
        businessId: caller.businessId,
        businessAccessId: caller.accessId,
        benefitCodeId: facts.benefitCodeId,
        workspaceId: facts.workspaceId,
        code: facts.code,
        result,
        offerId: context.offer?.id ?? null,
        bookingId: tied.bookingId,
      })
      .returning({ id: codeValidation.id });
    return row!.id;
  }

  /** The code's confirmed or no-show booking at this business today (FR-023, FR-024), if any. */
  private async bookingToday(
    caller: ProviderCaller,
    context: BusinessContext,
    facts: CodeFacts,
    now: Date,
  ): Promise<TiedBooking | null> {
    const [row] = await this.tx
      .select({ id: booking.id, date: booking.localDate, time: booking.localTime })
      .from(booking)
      .where(
        and(
          eq(booking.businessId, caller.businessId),
          eq(booking.codeId, facts.benefitCodeId),
          inArray(booking.status, ["confirmed", "no_show"]),
          eq(booking.localDate, todayIn(businessTimeZone(context.country), now)),
        ),
      )
      .orderBy(sql`${booking.localTime} NULLS LAST`, asc(booking.createdAt))
      .limit(1);
    return row ? { bookingId: row.id, date: row.date, time: clockOf(row.time) } : null;
  }

  /** The booking a validation is tied to, as the result shows it. */
  private async tiedBooking(bookingId: string | null): Promise<TiedBooking | null> {
    if (!bookingId) return null;
    const [row] = await this.tx
      .select({ date: booking.localDate, time: booking.localTime })
      .from(booking)
      .where(eq(booking.id, bookingId))
      .limit(1);
    return row ? { bookingId, date: row.date, time: clockOf(row.time) } : null;
  }

  /** `GET …/validations/:id`: the business's own validation, as it stands now. */
  async read(caller: ProviderCaller, validationId: string): Promise<ProviderValidationView> {
    const row = await this.load(caller.businessId, validationId);
    const context = await this.context(caller.businessId);
    const facts = row.code && row.benefitCodeId ? await this.codes.lookup(row.code) : null;
    const outcome = facts ? this.codes.outcome(facts, context.country, new Date()) : null;
    let offer: ProviderOffer | null = null;
    if (row.offerId) {
      const [stored] = await this.tx
        .select()
        .from(businessOffer)
        .where(eq(businessOffer.id, row.offerId))
        .limit(1);
      offer = stored ? offerView(stored) : null;
    }
    return this.viewOf(row, caller, context, facts, outcome, offer);
  }

  async load(businessId: string, validationId: string): Promise<ValidationRow> {
    const [row] = await this.tx
      .select()
      .from(codeValidation)
      .where(and(eq(codeValidation.id, validationId), eq(codeValidation.businessId, businessId)))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }

  private async viewOf(
    row: ValidationRow,
    caller: ProviderCaller,
    context: BusinessContext,
    facts: CodeFacts | null,
    outcome: CodeOutcome | null,
    offer: ProviderOffer | null = null,
    /** A validation made in this request has no purchase or redemption yet. */
    fresh = false,
  ): Promise<ProviderValidationView> {
    const valid = row.result === "valid";
    const registrable = isRegistrableResult(row.result);
    const [live] =
      registrable && !fresh
        ? await this.tx
            .select({ purchase, photoStatus: invoicePhoto.status })
            .from(purchase)
            .leftJoin(invoicePhoto, eq(invoicePhoto.id, purchase.invoicePhotoId))
            .where(and(eq(purchase.validationId, row.id), isNull(purchase.cancelledAt)))
            .orderBy(desc(purchase.receivedAt))
            .limit(1)
        : [];
    const [redeemed] =
      valid && !fresh
        ? await this.tx
            .select({ id: redemption.id, points: redemption.points })
            .from(redemption)
            .where(eq(redemption.validationId, row.id))
            .limit(1)
        : [];
    const day = (result: string) => (row.result === result && outcome ? outcome : null);
    const plainOffer = offer && {
      guestDiscountBp: offer.guestDiscountBp,
      conditionEs: offer.conditionEs,
      conditionEn: offer.conditionEn,
    };
    return {
      validationId: row.id,
      createdAt: row.createdAt.toISOString(),
      result: row.result,
      code: row.code,
      validUntil: day("valid")?.lastDay ?? null,
      lastDay: (day("expired") ?? day("booking"))?.lastDay ?? null,
      firstDay: day("not_yet_valid")?.firstDay ?? null,
      place: registrable && facts ? { zoneName: facts.zoneName, country: facts.country } : null,
      offer: registrable ? plainOffer : null,
      balance: valid && context.isShop && facts ? facts.balance : null,
      purchase: live ? purchaseView(live.purchase, live.photoStatus, caller) : null,
      redemption: redeemed ? { redemptionId: redeemed.id, points: redeemed.points } : null,
      registrableUntil: registrable ? registrableUntil(row.createdAt).toISOString() : null,
      booking: await this.tiedBooking(row.bookingId),
    };
  }
}
