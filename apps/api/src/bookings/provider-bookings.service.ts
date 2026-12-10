import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gt, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";
import type {
  ProviderBookingLink,
  ProviderBookingList,
  ProviderBookingListView,
  ProviderBookingProposeBody,
  ProviderBookingView,
  ProviderBookingVisit,
} from "@guidesk/contracts";
import {
  booking,
  business,
  currentBusinessAccess,
  withRlsContext,
  type DbHandle,
} from "@guidesk/db";
import {
  benefitCodeValidity,
  BOOKING_RATE_LIMITS,
  businessTimeZone,
  movableFrom,
  visitOpen,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE, REQUEST_DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import type { ProviderCaller } from "../provider/caller.js";
import { ProviderValidationsService } from "../provider/validations.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { BookingLinkService } from "./link.service.js";
import { bookingListConditions } from "./lists.js";
import { bookingSlot, checkAskedFields, consumeBookingLimit } from "./slot.js";
import { providerBookingRow, providerBookingView, type BookingCodeFacts } from "./views.js";

type BookingRow = typeof booking.$inferSelect;

/** A list never grows past this; the panel shows the newest. */
const LIST_MAX = 500;
/** A booking ID that names nothing, so a bad link costs the same work as a good one (D1). */
const NO_BOOKING = "00000000-0000-4000-8000-000000000000";

interface CodeRow extends Record<string, unknown> {
  booking_id: string;
  code: string;
  revoked_at: string | Date | null;
  check_in_date: string;
  checkout_date: string;
  extended_until: string | null;
  time_zone: string;
}

/** The code facts and the code's window, for the view and for a proposal. */
interface CodeWindow extends BookingCodeFacts {
  firstDay: string;
  active: boolean;
}

/**
 * The panel's «Reservas» (spec 030 US2, contracts/bookings-api.md): the lists, the booking page and
 * the answers, all in the request transaction under the business's row-level security. Answers are
 * conditional updates: the first wins and the second gets 409 (research D6), and none lands once
 * the booking's time has passed (D7). `booking_guard` stamps who answered and when.
 */
@Injectable()
export class ProviderBookingsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly rateLimit: RateLimitService,
    private readonly links: BookingLinkService,
    private readonly securityLog: SecurityLogService,
    private readonly validations: ProviderValidationsService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(REQUEST_DB_HANDLE) private readonly requestHandle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * `GET booking-links/:token` (research D1, D2): the booking of a valid token, for a signed-in
   * access of its business. A malformed token, a wrong MAC and another business's booking answer
   * the same 404 after the same queries.
   */
  async openLink(userId: string, ipKey: string, token: string): Promise<ProviderBookingLink> {
    await consumeBookingLimit(
      this.rateLimit,
      `booking-link:user:${userId}`,
      BOOKING_RATE_LIMITS.linkOpensPerAccess,
    );
    await consumeBookingLimit(
      this.rateLimit,
      `booking-link:ip:${ipKey}`,
      BOOKING_RATE_LIMITS.linkOpensPerAddress,
    );
    const bookingId = this.links.bookingIdOf(token);
    // The system handle finds the business; the access check below is the business's own.
    const [row] = await this.handle.db
      .select({ businessId: booking.businessId })
      .from(booking)
      .where(eq(booking.id, bookingId ?? NO_BOOKING));
    const businessId = row?.businessId ?? NO_BOOKING;
    const access = await withRlsContext(this.requestHandle.db, { userId, businessId }, (tx) =>
      currentBusinessAccess(tx),
    );
    if (!bookingId || !row || !access) {
      if (row) {
        await this.securityLog.record({
          type: "access.cross_business_denied",
          outcome: "denied",
          actorUserId: userId,
          targetType: "business",
          targetId: businessId,
        });
      }
      throw new ApiProblem(404, "not_found");
    }
    return { businessId, bookingId };
  }

  /** `GET businesses/:businessId/bookings?view=` (data model, panel lists): two queries. */
  async list(
    caller: ProviderCaller,
    view: ProviderBookingListView,
    now = new Date(),
  ): Promise<ProviderBookingList> {
    const lists = bookingListConditions(now);
    const order =
      view === "past" ? [desc(booking.overAt)] : [asc(booking.answerBy), asc(booking.createdAt)];
    const rows = await this.tx
      .select()
      .from(booking)
      .where(and(eq(booking.businessId, caller.businessId), lists[view]))
      .orderBy(...order)
      .limit(LIST_MAX);
    const [counts] = await this.tx
      .select({
        answer: sql<number>`count(*) FILTER (WHERE ${lists.answer})::int`,
        upcoming: sql<number>`count(*) FILTER (WHERE ${lists.upcoming})::int`,
        past: sql<number>`count(*) FILTER (WHERE ${lists.past})::int`,
      })
      .from(booking)
      .where(eq(booking.businessId, caller.businessId));
    return {
      items: rows.map((row) => providerBookingRow(row, now)),
      counts: counts ?? { answer: 0, upcoming: 0, past: 0 },
    };
  }

  /** `GET businesses/:businessId/bookings/:bookingId`. */
  async detail(
    caller: ProviderCaller,
    bookingId: string,
    now = new Date(),
  ): Promise<ProviderBookingView> {
    return this.view(caller, await this.rowOf(caller, bookingId), now);
  }

  /** «Confirmar» and «No hay espacio» (FR-013); the guard stamps the decline's `no_space`. */
  async answer(
    caller: ProviderCaller,
    bookingId: string,
    to: "confirmed" | "declined",
    now = new Date(),
  ): Promise<ProviderBookingView> {
    await this.beforeAnswer(caller);
    const [updated] = await this.tx
      .update(booking)
      .set({ status: to })
      .where(this.answerable(caller, bookingId, to, now))
      .returning();
    if (!updated) throw await this.refusal(caller, bookingId, now);
    return this.view(caller, updated, now);
  }

  /**
   * «Proponer otra hora» (FR-013): a date while the code is valid and the business is open, with
   * the same checks as the guest's request; the proposal's time becomes the new deadlines.
   */
  async propose(
    caller: ProviderCaller,
    bookingId: string,
    body: ProviderBookingProposeBody,
    now = new Date(),
  ): Promise<ProviderBookingView> {
    await this.beforeAnswer(caller);
    const row = await this.rowOf(caller, bookingId);
    // An answered booking, or one past its time, says so before any check of the new date.
    if (!movableFrom("proposed", "access").includes(row.status) || row.answerBy <= now) {
      throw refusalOf(row, now);
    }
    const shop = await this.shopOf(caller.businessId);
    checkAskedFields({ time: shop.bookingAsksTime }, { time: body.time !== undefined });
    const code = await this.codeOf(row, now);
    const time = body.time ?? null;
    const deadlines = bookingSlot({
      hours: shop.hours,
      timeZone: businessTimeZone(shop.country),
      window: { firstDay: code.firstDay, lastDay: code.validUntil },
      date: body.date,
      time,
      now,
    });
    // A revoked code has no valid day left, whatever its dates say.
    if (!code.active) {
      throw new ApiProblem(409, "date_outside_code", undefined, {
        details: { lastDay: code.validUntil },
      });
    }
    const [updated] = await this.tx
      .update(booking)
      .set({
        status: "proposed",
        proposedDate: body.date,
        proposedTime: time,
        answerBy: deadlines.answerBy,
        overAt: deadlines.overAt,
      })
      .where(this.answerable(caller, bookingId, "proposed", now))
      .returning();
    if (!updated) throw await this.refusal(caller, bookingId, now);
    return this.view(caller, updated, now);
  }

  /**
   * «No llegaron» (FR-023): a confirmed booking past its time, with no purchase, closes as a
   * no-show. A purchase for the code there later that day still ties to it.
   */
  async noShow(
    caller: ProviderCaller,
    bookingId: string,
    now = new Date(),
  ): Promise<ProviderBookingView> {
    await this.beforeAnswer(caller);
    const [updated] = await this.tx
      .update(booking)
      .set({ status: "no_show" })
      .where(
        and(
          eq(booking.id, bookingId),
          eq(booking.businessId, caller.businessId),
          eq(booking.status, "confirmed"),
          isNull(booking.purchaseId),
          // The guard's clock, so «No llegaron» right at the booking's time is a 409, never its
          // `booking_not_over`.
          lte(booking.overAt, sql`now()`),
        ),
      )
      .returning();
    if (!updated) throw afterRefusalOf(await this.rowOf(caller, bookingId), now);
    return this.view(caller, updated, now);
  }

  /**
   * «Vinieron: registrar» (FR-021, FR-022): a validation of the booking's code tied to it, for
   * 029's purchase form. Only for a confirmed booking, from its time for 24 hours; within that
   * window an ended code is a `booking` validation (R2), and after it the answer is `code_ended`.
   */
  async visit(
    caller: ProviderCaller,
    bookingId: string,
    now = new Date(),
  ): Promise<ProviderBookingVisit> {
    await this.beforeAnswer(caller);
    // The booking's row stays locked to the end of the request, so a second tap at the same time
    // waits here and then answers the first tap's validation: one validation per visit.
    const row = await this.rowOf(caller, bookingId, true);
    if (row.status !== "confirmed" || row.overAt > now) throw afterRefusalOf(row, now);
    if (!visitOpen(row.overAt, now)) throw new ApiProblem(409, "code_ended");
    const { code } = await this.codeOf(row, now);
    const validationId = await this.validations.forBooking(caller, { bookingId, code }, now);
    return { validationId, code };
  }

  /** The answer limit (D10), then a business in the network (as 029's writes). */
  private async beforeAnswer(caller: ProviderCaller): Promise<void> {
    await consumeBookingLimit(
      this.rateLimit,
      `booking-answer:access:${caller.accessId}`,
      BOOKING_RATE_LIMITS.answersPerAccess,
    );
    const shop = await this.shopOf(caller.businessId);
    if (shop.status === "out") throw new ApiProblem(409, "business_out");
  }

  /** The conditional update's filter: this business's booking, still answerable now. */
  private answerable(
    caller: ProviderCaller,
    bookingId: string,
    to: "confirmed" | "declined" | "proposed",
    now: Date,
  ): SQL | undefined {
    return and(
      eq(booking.id, bookingId),
      eq(booking.businessId, caller.businessId),
      inArray(booking.status, movableFrom(to, "access")),
      gt(booking.answerBy, now),
    );
  }

  /** Why an answer changed nothing: not found, past its time, or already answered (FR-015). */
  private async refusal(caller: ProviderCaller, bookingId: string, now: Date): Promise<ApiProblem> {
    return refusalOf(await this.rowOf(caller, bookingId), now);
  }

  private async rowOf(
    caller: ProviderCaller,
    bookingId: string,
    lock = false,
  ): Promise<BookingRow> {
    const query = this.tx
      .select()
      .from(booking)
      .where(and(eq(booking.id, bookingId), eq(booking.businessId, caller.businessId)));
    const [row] = lock ? await query.for("update") : await query;
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }

  private async shopOf(businessId: string) {
    const [row] = await this.tx
      .select({
        status: business.status,
        country: business.country,
        hours: business.hours,
        bookingAsksTime: business.bookingAsksTime,
        bookingAsksParty: business.bookingAsksParty,
      })
      .from(business)
      .where(eq(business.id, businessId));
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }

  /** The booking's code through `provider_booking_codes` (0055): its dates and nothing else. */
  private async codeOf(row: BookingRow, now: Date): Promise<CodeWindow> {
    const { rows } = await this.tx.execute<CodeRow>(
      sql`SELECT * FROM provider_booking_codes(ARRAY[${row.id}]::uuid[])`,
    );
    const facts = rows[0];
    if (!facts) throw new ApiProblem(404, "not_found");
    const checkInDate = String(facts.check_in_date).slice(0, 10);
    const validity = benefitCodeValidity(
      {
        checkInDate,
        checkoutDate: String(facts.checkout_date).slice(0, 10),
        extendedUntil: facts.extended_until ? String(facts.extended_until).slice(0, 10) : null,
        revokedAt: facts.revoked_at ? new Date(facts.revoked_at) : null,
        timeZone: facts.time_zone,
      },
      now,
    );
    return {
      code: facts.code,
      validUntil: validity.lastDay,
      firstDay: checkInDate,
      active: validity.state === "active" || validity.state === "upcoming",
    };
  }

  private async view(
    caller: ProviderCaller,
    row: BookingRow,
    now: Date,
  ): Promise<ProviderBookingView> {
    const [shop, code] = await Promise.all([this.shopOf(caller.businessId), this.codeOf(row, now)]);
    return providerBookingView(
      row,
      code,
      { time: shop.bookingAsksTime, party: shop.bookingAsksParty },
      now,
    );
  }
}

/**
 * The 409 for «No llegaron» or «Vinieron: registrar» that can't land (contracts/bookings-api.md):
 * before the booking's time, a purchase already tied, or another status. A confirmed booking is
 * refused only before its time, by the server's clock or the database's.
 */
function afterRefusalOf(row: BookingRow, now: Date): ApiProblem {
  if (row.status === "came") return new ApiProblem(409, "already_registered");
  if (row.status === "confirmed") return new ApiProblem(409, "not_over");
  return new ApiProblem(409, "already_answered", undefined, {
    details: { current: providerBookingRow(row, now).status },
  });
}

/**
 * The 409 for a booking an answer can't move (FR-015): past its time, whether or not the tick has
 * made it `unconfirmed` yet, or answered first.
 */
function refusalOf(row: BookingRow, now: Date): ApiProblem {
  const open = row.status === "pending" || row.status === "proposed";
  if (row.status === "unconfirmed" || (open && row.answerBy <= now)) {
    return new ApiProblem(409, "too_late");
  }
  // ProblemDetails are flat, so the refusal names the booking's status and the panel reloads it.
  return new ApiProblem(409, "already_answered", undefined, {
    details: { current: providerBookingRow(row, now).status },
  });
}
