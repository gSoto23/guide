import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, exists, gt, inArray, lte, sql } from "drizzle-orm";
import type {
  GuestBookingAction,
  GuestBookingBody,
  GuestBookingCreated,
  GuestBookingView,
} from "@guidesk/contracts";
import { benefitCode, booking, business, businessOffer, type DbHandle } from "@guidesk/db";
import {
  benefitCodeValidity,
  BOOKING_RATE_LIMITS,
  BOOKING_REPEAT_SECONDS,
  bookingMessage,
  bookingWhatsAppUrl,
  businessTimeZone,
} from "@guidesk/domain";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";
import type { GuestTarget } from "../guest/guest-context.js";
import type { GuestStayRow } from "../guest/stays.service.js";
import { BookingLinkService } from "./link.service.js";
import { bookingSlot, checkAskedFields, consumeBookingLimit } from "./slot.js";
import { guestActionsOf, guestBookingView } from "./views.js";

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
    await consumeBookingLimit(
      this.rateLimit,
      `booking-create:stay:${stayRow.id}`,
      BOOKING_RATE_LIMITS.createPerStay,
    );
    await consumeBookingLimit(
      this.rateLimit,
      `booking-create:ip:${request.ipKey}`,
      BOOKING_RATE_LIMITS.createPerAddress,
    );

    const place = await this.reads.placeOf(target.workspaceId, target.propertyId);
    const found = place.country ? await this.bookable(body.businessId, place.country) : undefined;
    // A guest sees only businesses of the house's kind (spec 031b FR-003); a demo business has no
    // number and never gets a link (FR-005).
    if (!found || found.demo !== place.demo) throw new ApiProblem(404, "not_found");
    if (found.demo) throw new ApiProblem(409, "demo_business");
    const { bookingWhatsapp } = found;
    if (!bookingWhatsapp) throw new ApiProblem(404, "not_found");
    const shop = { ...found, bookingWhatsapp };

    const code = await this.reads.latestCodeOf(stayRow.id);
    if (!code || code.revokedAt) throw new ApiProblem(409, "code_not_valid");
    const validity = benefitCodeValidity(
      { ...stayRow, extendedUntil: code.extendedUntil, revokedAt: null, timeZone: place.timeZone },
      now,
    );
    if (validity.state !== "active") throw new ApiProblem(409, "code_not_valid");

    checkAskedFields(
      { time: shop.bookingAsksTime, party: shop.bookingAsksParty },
      { time: body.time !== undefined, party: body.party !== undefined },
    );
    const time = body.time ?? null;
    const deadlines = bookingSlot({
      hours: shop.hours,
      timeZone: businessTimeZone(shop.country),
      window: { firstDay: stayRow.checkInDate, lastDay: validity.lastDay },
      date: body.date,
      time,
      now,
    });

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

  /** The stay's bookings, newest first, with each business's name (FR-016, FR-017). */
  async list(stayRow: GuestStayRow, now = new Date()): Promise<GuestBookingView[]> {
    const rows = await this.handle.db
      .select({ row: booking, businessName: business.name })
      .from(booking)
      .innerJoin(benefitCode, eq(benefitCode.id, booking.codeId))
      .innerJoin(business, eq(business.id, booking.businessId))
      .where(eq(benefitCode.stayId, stayRow.id))
      .orderBy(desc(booking.createdAt), desc(booking.id))
      .limit(GUEST_LIST_MAX);
    return rows.map(({ row, businessName }) => guestBookingView(row, businessName, now));
  }

  /**
   * The guest accepts or declines a proposal, or cancels (R1, FR-018, FR-019), as one conditional
   * update on the booking's status and deadline, so a business answer or the tick that lands first
   * wins. Accepting moves the booking to the proposed date and time; the proposal already set the
   * deadlines. `booking_guard` logs the move as the guest's and stamps a cancel's reason `guest`.
   */
  async act(
    stayRow: GuestStayRow,
    bookingId: string,
    action: GuestBookingAction,
    now = new Date(),
  ): Promise<GuestBookingView> {
    const own = await this.ownBooking(stayRow.id, bookingId);
    if (!guestActionsOf(own.row, now).includes(action)) throw guestRefusal(own.row, now);
    const deadline = own.row.status === "confirmed" ? booking.overAt : booking.answerBy;
    const changes =
      action === "accept"
        ? {
            status: "confirmed" as const,
            localDate: sql`${booking.proposedDate}`,
            localTime: sql`${booking.proposedTime}`,
          }
        : { status: "cancelled" as const, reason: "guest" as const };
    const updated = await this.handle.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
      const [row] = await tx
        .update(booking)
        .set(changes)
        .where(
          and(eq(booking.id, own.row.id), eq(booking.status, own.row.status), gt(deadline, now)),
        )
        .returning();
      return row;
    });
    if (!updated) throw guestRefusal((await this.ownBooking(stayRow.id, bookingId)).row, now);
    return guestBookingView(updated, own.businessName, now);
  }

  /** One of this stay's bookings; 404 for another stay's, like a missing one. */
  private async ownBooking(stayId: string, bookingId: string) {
    const [found] = await this.handle.db
      .select({ row: booking, businessName: business.name })
      .from(booking)
      .innerJoin(benefitCode, eq(benefitCode.id, booking.codeId))
      .innerJoin(business, eq(business.id, booking.businessId))
      .where(and(eq(booking.id, bookingId), eq(benefitCode.stayId, stayId)));
    if (!found) throw new ApiProblem(404, "not_found");
    return found;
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
        demo: business.demo,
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
    return row;
  }
}

/** Far more than a stay makes at the creation limit; keeps the read bounded. */
const GUEST_LIST_MAX = 200;

/**
 * The 409 for a guest action that can't apply: past the booking's time (`too_late`), or the
 * booking moved first (`already_answered`, naming what the guest now sees).
 */
function guestRefusal(row: typeof booking.$inferSelect, now: Date): ApiProblem {
  const current = guestBookingView(row, "", now).status;
  if (current === "unconfirmed" || current === "past") return new ApiProblem(409, "too_late");
  return new ApiProblem(409, "already_answered", undefined, { details: { current } });
}
