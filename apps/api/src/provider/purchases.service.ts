import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type {
  ProviderCorrectionBody,
  ProviderPurchaseBody,
  ProviderPurchases,
  ProviderPurchaseView,
} from "@guidesk/contracts";
import { booking, businessOffer, codeValidation, invoicePhoto, purchase } from "@guidesk/db";
import {
  addDays,
  businessTimeZone,
  clampDeviceTime,
  isCorrectable,
  isRegistrable,
  isRegistrableResult,
  REGISTRABLE_RESULTS,
  REGISTRATION_WINDOW_MS,
  registrableUntil,
  todayIn,
  zonedTimeToInstant,
} from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import type { ProviderCaller } from "./caller.js";
import { ProviderInvoicePhotosService } from "./invoice-photos.service.js";
import { ProviderLimitsService } from "./limits.service.js";
import { ProviderValidationsService } from "./validations.service.js";
import { purchaseView } from "./views.js";

type PurchaseRow = typeof purchase.$inferSelect;

/** The purchase guard's refusals (migration 0052), for the rare race the checks above miss. */
const GUARD_PROBLEMS: Record<string, [number, ConstructorParameters<typeof ApiProblem>[1]]> = {
  validation_not_found: [404, "not_found"],
  validation_not_valid: [409, "validation_not_valid"],
  validation_expired: [409, "validation_expired"],
  no_offer: [409, "no_offer"],
  correction_closed: [409, "correction_closed"],
  purchase_cancelled: [409, "purchase_cancelled"],
};

function translateGuardError(error: unknown): never {
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  if (cause?.code !== "23514") throw error;
  if (cause.message === "photo_not_found") {
    // The worker rejected the photo between the check and the write.
    throw new ApiProblem(422, "validation_failed", undefined, {
      fields: { photoId: ["rejected"] },
    });
  }
  const known = GUARD_PROBLEMS[cause.message ?? ""];
  if (known) throw new ApiProblem(known[0], known[1]);
  throw error;
}

/**
 * Purchases (spec 029 US3: FR-015 to FR-022): one live purchase per validation, idempotent by the
 * phone's `sendId`, with the total, the invoice photo and the location. The database copies the
 * offer, computes the commission and credits the points (migration 0052); this service checks
 * first so the cashier gets the contract's errors.
 */
@Injectable()
export class ProviderPurchasesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly validations: ProviderValidationsService,
    private readonly photos: ProviderInvoicePhotosService,
    private readonly limits: ProviderLimitsService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `POST …/purchases`: `created` false when the same send arrives again (200). */
  async register(
    caller: ProviderCaller,
    body: ProviderPurchaseBody,
  ): Promise<{ created: boolean; view: ProviderPurchaseView }> {
    const context = await this.validations.context(caller.businessId);
    if (context.status === "out") throw new ApiProblem(409, "business_out");
    const live = await this.liveFor(caller.businessId, body.validationId);
    if (live) return this.replay(live, body.sendId, caller);
    await this.limits.consumeWrite(caller);
    const validation = await this.validations.load(caller.businessId, body.validationId);
    // A `booking` validation is spec 030's R2 exception (SEC-23).
    if (!isRegistrableResult(validation.result)) {
      throw new ApiProblem(409, "validation_not_valid");
    }
    if (!validation.offerId) throw new ApiProblem(409, "no_offer");
    // The database clamps the device time against its own clock (migration 0052); this check
    // only answers the contract's error first. A `booking` validation's cap at its booking's time
    // + 24 h (migration 0056) is the database's alone, answered as the same 409.
    const deviceTime = new Date(body.deviceTime);
    const clamp = clampDeviceTime(deviceTime, new Date(), validation.createdAt);
    if (!isRegistrable(validation.createdAt, clamp.deviceTime)) {
      throw new ApiProblem(409, "validation_expired");
    }
    // Spec 039 FR-030: the photo is optional; one that is given must be usable.
    const photo = body.photoId
      ? await this.photos.usable(caller, body.photoId, body.validationId)
      : null;
    const [offer] = await this.tx
      .select()
      .from(businessOffer)
      .where(eq(businessOffer.id, validation.offerId))
      .limit(1);
    const [row] = await this.tx
      .insert(purchase)
      .values({
        businessId: caller.businessId,
        validationId: validation.id,
        sendId: body.sendId,
        benefitCodeId: validation.benefitCodeId,
        workspaceId: validation.workspaceId,
        code: validation.code ?? "",
        offerId: validation.offerId,
        guestDiscountBp: offer!.guestDiscountBp,
        guideskCommissionBp: offer!.guideskCommissionBp,
        hostCommissionBp: offer!.hostCommissionBp,
        totalCrc: body.totalCrc,
        invoicePhotoId: photo?.id ?? null,
        latitude: body.latitude,
        longitude: body.longitude,
        accuracyM: Math.round(body.accuracyM),
        deviceTime,
        registeredBy: caller.accessId,
      })
      .onConflictDoNothing()
      .returning()
      .catch(translateGuardError);
    if (!row) {
      // Another send for this validation committed first (AC-SEC-005).
      const winner = await this.liveFor(caller.businessId, body.validationId);
      if (!winner) throw new ApiProblem(409, "already_registered");
      return this.replay(winner, body.sendId, caller);
    }
    // A device time before the validation or ahead of the server: the ledger trigger warns staff.
    if (photo) this.photos.process(photo);
    return { created: true, view: purchaseView(row, photo?.status ?? null, caller) };
  }

  /** `PATCH …/purchases/:id`: the total, the photo or both, within 30 minutes (FR-020). */
  async correct(
    caller: ProviderCaller,
    purchaseId: string,
    body: ProviderCorrectionBody,
  ): Promise<ProviderPurchaseView> {
    const row = await this.correctable(caller, purchaseId);
    await this.limits.consumeWrite(caller);
    const photo = body.photoId
      ? await this.photos.usable(caller, body.photoId, row.validationId)
      : null;
    const [updated] = await this.tx
      .update(purchase)
      .set({
        ...(body.totalCrc === undefined ? {} : { totalCrc: body.totalCrc }),
        ...(photo ? { invoicePhotoId: photo.id } : {}),
        correctedAt: new Date(),
      })
      .where(eq(purchase.id, row.id))
      .returning()
      .catch(translateGuardError);
    if (photo) this.photos.process(photo);
    return purchaseView(updated!, await this.photoStatus(updated!.invoicePhotoId), caller);
  }

  /** `POST …/purchases/:id/cancel`: the points go back; the validation may be registered again. */
  async cancel(caller: ProviderCaller, purchaseId: string): Promise<ProviderPurchaseView> {
    const row = await this.correctable(caller, purchaseId);
    await this.limits.consumeWrite(caller);
    const [updated] = await this.tx
      .update(purchase)
      .set({ cancelledAt: new Date() })
      .where(eq(purchase.id, row.id))
      .returning()
      .catch(translateGuardError);
    return purchaseView(updated!, await this.photoStatus(updated!.invoicePhotoId), caller);
  }

  /**
   * `GET …/purchases`: the day's purchases by device time in the business's zone, the valid
   * validations still waiting for a purchase (each code's latest only), the day's redemptions
   * (spec 039, «Canjes») and the day's totals (FR-022), in 4 queries.
   */
  async list(caller: ProviderCaller, day?: string): Promise<ProviderPurchases> {
    const timeZone = await this.timeZoneOf(caller);
    const today = todayIn(timeZone);
    const theDay = day ?? today;
    // A Caja sees the business's today only; another day is the Dueño's (FR-035, AC-SEC-002).
    if (theDay !== today && caller.role !== "owner") throw new ApiProblem(404, "not_found");
    const from = zonedTimeToInstant(theDay, "00:00", timeZone);
    const to = zonedTimeToInstant(addDays(theDay, 1), "00:00", timeZone);
    const now = new Date();
    const [rows, pending, redeemed] = await Promise.all([
      this.tx
        .select({ purchase, photoStatus: invoicePhoto.status })
        .from(purchase)
        .leftJoin(invoicePhoto, eq(invoicePhoto.id, purchase.invoicePhotoId))
        .where(
          and(
            eq(purchase.businessId, caller.businessId),
            gte(purchase.deviceTime, from),
            lt(purchase.deviceTime, to),
          ),
        )
        .orderBy(desc(purchase.deviceTime)),
      this.tx
        .select({
          validationId: codeValidation.id,
          code: codeValidation.code,
          createdAt: codeValidation.createdAt,
          result: codeValidation.result,
          bookingOverAt: booking.overAt,
        })
        .from(codeValidation)
        .leftJoin(booking, eq(booking.id, codeValidation.bookingId))
        .where(
          and(
            eq(codeValidation.businessId, caller.businessId),
            inArray(codeValidation.result, [...REGISTRABLE_RESULTS]),
            gte(codeValidation.createdAt, new Date(now.getTime() - REGISTRATION_WINDOW_MS)),
            // A `booking` validation also ends 24 hours after its booking's time (R2, SEC-23).
            or(
              ne(codeValidation.result, "booking"),
              gt(booking.overAt, new Date(now.getTime() - REGISTRATION_WINDOW_MS)),
            ),
            sql`NOT EXISTS (SELECT 1 FROM purchase p WHERE p.validation_id = ${codeValidation.id}
              AND p.cancelled_at IS NULL)`,
            sql`NOT EXISTS (SELECT 1 FROM redemption r WHERE r.validation_id = ${codeValidation.id})`,
            // One row per code (spec 039 review): a code validated again here, a re-scan or a
            // second phone, leaves only its latest validation, whether that one is used or not.
            sql`NOT EXISTS (SELECT 1 FROM code_validation later
              WHERE later.business_id = ${codeValidation.businessId}
                AND later.benefit_code_id = ${codeValidation.benefitCodeId}
                AND later.result IN ${[...REGISTRABLE_RESULTS]}
                AND (later.created_at, later.id)
                  > (${codeValidation.createdAt}, ${codeValidation.id}))`,
          ),
        )
        .orderBy(desc(codeValidation.createdAt)),
      // What the guest took, never what Guidesk pays the shop for it (no cost).
      this.tx.execute<{
        id: string;
        code: string;
        created_at: Date | string;
        points: number;
        items: Array<{ name: string; points: number }>;
      }>(sql`
        SELECT r.id, r.code, r.created_at, r.points,
          (SELECT coalesce(json_agg(json_build_object('name', i.name, 'points', i.points)
             ORDER BY i.points, i.name), '[]'::json)
           FROM redemption_item i WHERE i.redemption_id = r.id) AS items
        FROM redemption r
        WHERE r.business_id = ${caller.businessId} AND r.created_at >= ${from}
          AND r.created_at < ${to}
        ORDER BY r.created_at DESC, r.id
      `),
    ]);
    const purchases = rows.map((item) =>
      purchaseView(item.purchase, item.photoStatus, caller, now),
    );
    const live = purchases.filter((item) => !item.cancelled);
    return {
      day: theDay,
      purchases,
      pendingValidations: pending.map((item) => ({
        validationId: item.validationId,
        code: item.code ?? "",
        createdAt: item.createdAt.toISOString(),
        registrableUntil: registrableUntil(
          item.createdAt,
          item.result === "booking" ? item.bookingOverAt : null,
        ).toISOString(),
      })),
      redemptions: redeemed.rows.map((row) => ({
        redemptionId: row.id,
        code: row.code,
        createdAt: new Date(row.created_at).toISOString(),
        points: Number(row.points),
        items: row.items.map((item) => ({ name: item.name, points: Number(item.points) })),
      })),
      totals: {
        count: live.length,
        salesCrc: live.reduce((sum, item) => sum + item.totalCrc, 0),
      },
    };
  }

  /** `GET …/purchases/:id/invoice`: a short-lived link to the cleaned photo (FR-043). */
  async invoiceUrl(caller: ProviderCaller, purchaseId: string): Promise<string> {
    const conditions = [eq(purchase.id, purchaseId), eq(purchase.businessId, caller.businessId)];
    if (caller.role !== "owner") {
      // A Caja reaches the running month's invoices, as its Estado shows; older ones are the
      // Dueño's (FR-035, AC-SEC-002).
      const timeZone = await this.timeZoneOf(caller);
      const monthStart = `${todayIn(timeZone).slice(0, 7)}-01`;
      conditions.push(gte(purchase.deviceTime, zonedTimeToInstant(monthStart, "00:00", timeZone)));
    }
    const [row] = await this.tx
      .select({ status: invoicePhoto.status, objectKey: invoicePhoto.objectKey })
      .from(purchase)
      .innerJoin(invoicePhoto, eq(invoicePhoto.id, purchase.invoicePhotoId))
      .where(and(...conditions))
      .limit(1);
    if (!row || row.status !== "ready" || !row.objectKey) throw new ApiProblem(404, "not_found");
    return this.media.signedUrl(row.objectKey, "image/webp");
  }

  private async timeZoneOf(caller: ProviderCaller): Promise<string> {
    const { rows } = await this.tx.execute<{ country: string }>(
      sql`SELECT country::text AS country FROM business WHERE id = ${caller.businessId}`,
    );
    return businessTimeZone(rows[0]?.country ?? "CR");
  }

  private async liveFor(businessId: string, validationId: string): Promise<PurchaseRow | null> {
    const [row] = await this.tx
      .select()
      .from(purchase)
      .where(
        and(
          eq(purchase.businessId, businessId),
          eq(purchase.validationId, validationId),
          isNull(purchase.cancelledAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** The same send again answers the stored purchase; another send is a second phone (FR-028). */
  private async replay(row: PurchaseRow, sendId: string, caller: ProviderCaller) {
    if (row.sendId !== sendId) throw new ApiProblem(409, "already_registered");
    return {
      created: false,
      view: purchaseView(row, await this.photoStatus(row.invoicePhotoId), caller),
    };
  }

  /** A purchase the caller may still change: a Caja only its own (404 otherwise, FR-020). */
  private async correctable(caller: ProviderCaller, purchaseId: string): Promise<PurchaseRow> {
    const [row] = await this.tx
      .select()
      .from(purchase)
      .where(and(eq(purchase.id, purchaseId), eq(purchase.businessId, caller.businessId)))
      .limit(1);
    if (!row || (caller.role !== "owner" && row.registeredBy !== caller.accessId)) {
      throw new ApiProblem(404, "not_found");
    }
    if (row.cancelledAt) throw new ApiProblem(409, "purchase_cancelled");
    if (!isCorrectable(row.receivedAt, new Date())) throw new ApiProblem(409, "correction_closed");
    return row;
  }

  private async photoStatus(photoId: string | null) {
    if (photoId === null) return null;
    const [row] = await this.tx
      .select({ status: invoicePhoto.status })
      .from(invoicePhoto)
      .where(eq(invoicePhoto.id, photoId))
      .limit(1);
    return row?.status ?? null;
  }
}
