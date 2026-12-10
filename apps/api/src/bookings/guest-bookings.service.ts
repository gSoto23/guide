import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, exists, gt, inArray, lte, sql } from "drizzle-orm";
import type { GuestBookingBody, GuestBookingCreated } from "@guidesk/contracts";
import { benefitCode, booking, business, businessOffer, type DbHandle } from "@guidesk/db";
import {
  benefitCodeValidity,
  BOOKING_LEAD_MINUTES,
  BOOKING_RATE_LIMITS,
  BOOKING_REPEAT_SECONDS,
  bookingDeadlines,
  bookingMessage,
  bookingTimes,
  bookingWhatsAppUrl,
  businessTimeZone,
  todayIn,
  type BookingWindow,
} from "@guidesk/domain";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";
import type { GuestTarget } from "../guest/guest-context.js";
import type { GuestStayRow } from "../guest/stays.service.js";
import { BookingLinkService } from "./link.service.js";
import { guestBookingView } from "./views.js";

export interface GuestBookingRequest {
  target: GuestTarget;
  stayRow: GuestStayRow;
  /** The hashed client address of the guest limits. */
  ipKey: string;
  language: "es" | "en";
  body: GuestBookingBody;
}

/**
 * A stay-link guest books at a network business (spec 030 US1, contracts/bookings-api.md). The
 * booking is saved pending before the guest leaves for WhatsApp, and the answer carries the `wa.me`
 * link with the prefilled message. Guidesk never learns the guest's number.
 */
@Injectable()
export class GuestBookingsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly reads: BenefitsReadService,
    private readonly rateLimit: RateLimitService,
    private readonly links: BookingLinkService,
  ) {}

  /** The checks run in the contract's order; `created` is false for a repeat (research D11). */
  async create(
    request: GuestBookingRequest,
    now = new Date(),
  ): Promise<{ created: boolean; result: GuestBookingCreated }> {
    const { target, stayRow, body } = request;
    await this.limit(`booking-create:stay:${stayRow.id}`, BOOKING_RATE_LIMITS.createPerStay);
    await this.limit(`booking-create:ip:${request.ipKey}`, BOOKING_RATE_LIMITS.createPerAddress);

    const place = await this.reads.placeOf(target.workspaceId, target.propertyId);
    const shop = place.country ? await this.bookable(body.businessId, place.country) : undefined;
    if (!shop) throw new ApiProblem(404, "not_found");

    const code = await this.reads.latestCodeOf(stayRow.id);
    if (!code || code.revokedAt) throw new ApiProblem(409, "code_not_valid");
    const validity = benefitCodeValidity(
      { ...stayRow, extendedUntil: code.extendedUntil, revokedAt: null, timeZone: place.timeZone },
      now,
    );
    if (validity.state !== "active") throw new ApiProblem(409, "code_not_valid");

    const fields: Record<string, string[]> = {};
    if (shop.bookingAsksTime !== (body.time !== undefined)) {
      fields.time = [shop.bookingAsksTime ? "required" : "not_asked"];
    }
    if (shop.bookingAsksParty !== (body.party !== undefined)) {
      fields.party = [shop.bookingAsksParty ? "required" : "not_asked"];
    }
    if (Object.keys(fields).length > 0) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
    }

    const timeZone = businessTimeZone(shop.country);
    const window: BookingWindow = { firstDay: stayRow.checkInDate, lastDay: validity.lastDay };
    const outside = () =>
      new ApiProblem(409, "date_outside_code", undefined, { details: { lastDay: window.lastDay } });
    if (
      body.date < todayIn(timeZone, now) ||
      body.date < window.firstDay ||
      body.date > window.lastDay
    ) {
      throw outside();
    }
    const time = body.time ?? null;
    const deadlines = bookingDeadlines(shop.hours, body.date, time, timeZone);
    if (!deadlines) throw new ApiProblem(409, "closed_then");
    const tooSoon = deadlines.answerBy.getTime() < now.getTime() + BOOKING_LEAD_MINUTES * 60_000;
    if (
      time !== null &&
      !bookingTimes(shop.hours, body.date, window, now, timeZone).includes(time)
    ) {
      // A step of that day's hours that isn't offered: too close to now, or past the code's end.
      throw tooSoon ? new ApiProblem(409, "too_soon") : outside();
    }
    if (tooSoon) throw new ApiProblem(409, "too_soon");

    const party = body.party ?? null;
    const note = body.note ?? null;
    const { created, row } = await this.handle.db.transaction(async (tx) => {
      // The code row is locked so two taps of «Abrir WhatsApp» are checked one after the other.
      await tx
        .select({ id: benefitCode.id })
        .from(benefitCode)
        .where(eq(benefitCode.id, code.id))
        .for("update");
      const [repeat] = await tx
        .select()
        .from(booking)
        .where(
          and(
            eq(booking.codeId, code.id),
            eq(booking.businessId, shop.id),
            eq(booking.status, "pending"),
            eq(booking.localDate, body.date),
            sql`${booking.localTime} IS NOT DISTINCT FROM ${time}::time`,
            sql`${booking.partySize} IS NOT DISTINCT FROM ${party}::smallint`,
            sql`${booking.note} IS NOT DISTINCT FROM ${note}::text`,
            gt(booking.createdAt, new Date(now.getTime() - BOOKING_REPEAT_SECONDS * 1000)),
          ),
        )
        .orderBy(desc(booking.createdAt))
        .limit(1);
      if (repeat) return { created: false, row: repeat };
      // The guard and the log read the actor from this setting (migration 0055).
      await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
      const [inserted] = await tx
        .insert(booking)
        .values({
          businessId: shop.id,
          codeId: code.id,
          localDate: body.date,
          localTime: time,
          partySize: party,
          note,
          language: request.language,
          answerBy: deadlines.answerBy,
          overAt: deadlines.overAt,
        })
        .returning();
      return { created: true, row: inserted! };
    });

    const message = bookingMessage(request.language, {
      businessName: shop.name,
      date: body.date,
      time,
      partySize: party,
      note,
      code: code.code,
      link: this.links.urlFor(row.id),
    });
    return {
      created,
      result: {
        booking: guestBookingView(row, shop.name, now),
        whatsappUrl: bookingWhatsAppUrl(shop.bookingWhatsapp, message),
      },
    };
  }

  private async limit(key: string, rule: { max: number; windowSeconds: number }): Promise<void> {
    const limit = await this.rateLimit.consume(key, rule.max, rule.windowSeconds);
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
  }

  /**
   * A business the guest can book from this house: in the network of its country with a current
   * offer (what the guide shows), not `out`, with bookings on.
   */
  private async bookable(businessId: string, country: string) {
    const [row] = await this.handle.db
      .select({
        id: business.id,
        name: business.name,
        country: business.country,
        hours: business.hours,
        bookingWhatsapp: business.bookingWhatsapp,
        bookingAsksTime: business.bookingAsksTime,
        bookingAsksParty: business.bookingAsksParty,
      })
      .from(business)
      .where(
        and(
          eq(business.id, businessId),
          eq(business.country, country),
          inArray(business.status, ["active", "warned"]),
          eq(business.bookingEnabled, true),
          exists(
            this.handle.db
              .select({ one: sql`1` })
              .from(businessOffer)
              .where(
                and(
                  eq(businessOffer.businessId, business.id),
                  lte(businessOffer.validFrom, sql`now()`),
                ),
              ),
          ),
        ),
      );
    return row && row.bookingWhatsapp
      ? { ...row, bookingWhatsapp: row.bookingWhatsapp }
      : undefined;
  }
}
