import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { APP_ROLE, benefitCode, booking, stay, type Database } from "@guidesk/db";
import { bookingDeadlines, COSTA_RICA_TIME_ZONE, todayIn } from "@guidesk/domain";
import type { SeedNetwork, SeedNetworkBusiness } from "./network.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** The times a seed guest asks for, in order, where the business asks for one. */
const ASKED_TIMES = ["19:00", "13:00", "12:30", "18:00", "12:00", "11:30", "08:00"];

export interface BookingSlot {
  date: string;
  time: string | null;
  answerBy: Date;
  overAt: Date;
}

/** A slot the business takes on `date`, as the guest's form offers it; null when it is closed. */
export function slotOn(business: SeedNetworkBusiness, date: string): BookingSlot | null {
  if (!business.bookings) return null;
  const times = business.bookings.asksTime ? ASKED_TIMES : [null];
  for (const time of times) {
    const deadlines = bookingDeadlines(business.hours, date, time, COSTA_RICA_TIME_ZONE);
    if (deadlines) return { date, time, ...deadlines };
  }
  return null;
}

/** A guest's booking request, inserted as the guest's form does (migration 0055 logs the guest). */
export async function insertBooking(
  tx: Tx,
  input: {
    business: SeedNetworkBusiness;
    codeId: string;
    slot: BookingSlot;
    partySize: number;
    language: "es" | "en";
    createdAt: Date;
  },
): Promise<string> {
  await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
  const [row] = await tx
    .insert(booking)
    .values({
      businessId: input.business.id,
      codeId: input.codeId,
      localDate: input.slot.date,
      localTime: input.slot.time,
      partySize: input.business.bookings?.asksParty ? input.partySize : null,
      language: input.language,
      answerBy: input.slot.answerBy,
      overAt: input.slot.overAt,
      createdAt: input.createdAt,
    })
    .returning({ id: booking.id });
  await tx.execute(sql`SELECT set_config('app.booking_actor', '', true)`);
  return row!.id;
}

/**
 * The business's own move (031b research R8): the update runs as the app role with the settings
 * the provider routes set for the business email's owner access, so the guard stamps the answer
 * and the log records the access, as when the business taps the button. Only the business that
 * email owns can answer (spec 039 research R6).
 */
export async function moveAsBusiness(
  tx: Tx,
  who: { userId: string; business: SeedNetworkBusiness },
  bookingId: string,
  set: Partial<
    Pick<
      typeof booking.$inferInsert,
      "status" | "proposedDate" | "proposedTime" | "answerBy" | "overAt"
    >
  >,
): Promise<void> {
  await tx.execute(sql.raw(`SET LOCAL ROLE ${APP_ROLE}`));
  await tx.execute(sql`SELECT set_config('app.user_id', ${who.userId}, true),
    set_config('app.workspace_id', '', true),
    set_config('app.business_id', ${who.business.id}, true),
    set_config('app.business_access_id', ${who.business.accessId}, true),
    set_config('app.business_role', 'owner', true)`);
  const moved = await tx
    .update(booking)
    .set(set)
    .where(eq(booking.id, bookingId))
    .returning({ id: booking.id });
  await tx.execute(sql`RESET ROLE`);
  await tx.execute(sql`SELECT set_config('app.user_id', '', true),
    set_config('app.business_id', '', true),
    set_config('app.business_access_id', '', true),
    set_config('app.business_role', '', true)`);
  if (moved.length !== 1) throw new Error("The seeded business could not move its booking.");
}

/** A move by the guest (`guest`) or by Guidesk itself (`system`), as the guard reads them. */
async function moveAs(
  tx: Tx,
  actor: "guest" | "system",
  bookingId: string,
  status: "cancelled" | "unconfirmed",
): Promise<void> {
  await tx.execute(
    sql`SELECT set_config('app.booking_actor', ${actor === "guest" ? "guest" : ""}, true)`,
  );
  await tx.update(booking).set({ status }).where(eq(booking.id, bookingId));
  await tx.execute(sql`SELECT set_config('app.booking_actor', '', true)`);
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type Wanted =
  "pending" | "confirmed" | "proposed" | "declined" | "cancelled" | "unconfirmed" | "no_show";
/**
 * The states the business itself answers into, and the requests waiting for its answer: only at
 * the business the business email owns.
 */
const ANSWERED: ReadonlySet<Wanted> = new Set([
  "pending",
  "confirmed",
  "proposed",
  "declined",
  "no_show",
]);

/**
 * Spec 031b T018 (FR-008, research R8): the current stays' bookings at the seed network, one in
 * each state a booking can rest in; `came` comes from a purchase (`seedPurchases`). Upcoming ones
 * fall in the next two days, past ones yesterday, so each reads as it should on any day.
 */
export async function seedBookings(
  tx: Tx,
  input: {
    workspaceId: string;
    /** The business email's account, which answers at the business it owns. */
    businessUserId: string;
    now: Date;
    network: SeedNetwork;
    properties: { id: string; key: SeedNetworkBusiness["near"] }[];
  },
): Promise<Record<Wanted, number>> {
  const today = todayIn(COSTA_RICA_TIME_ZONE, input.now);
  const yesterday = shiftDay(today, -1);
  const later = [shiftDay(today, 1), shiftDay(today, 2)];

  // The codes of the stays that hold yesterday to the day after tomorrow: the current stays.
  const codes = await tx
    .select({ id: benefitCode.id, propertyId: stay.propertyId })
    .from(benefitCode)
    .innerJoin(stay, eq(stay.id, benefitCode.stayId))
    .where(
      and(
        eq(stay.workspaceId, input.workspaceId),
        eq(stay.status, "active"),
        lte(stay.checkInDate, yesterday),
        gt(stay.checkoutDate, later[1]!),
        isNull(benefitCode.revokedAt),
      ),
    );
  const codeNear = (near: SeedNetworkBusiness["near"]) => {
    const propertyId = input.properties.find((item) => item.key === near)?.id;
    return codes.find((row) => row.propertyId === propertyId)?.id;
  };
  // Not at the business without an offer, nor at the one out of the network.
  const bookable = input.network.businesses.filter(
    (item) => item.bookings && item.offered && item.status?.to !== "out" && codeNear(item.near),
  );

  // Review finding 23: two requests wait for the business email's answer (provider drawing 14).
  const plan: { status: Wanted; days: string[]; category: "food" | "tours" }[] = [
    { status: "pending", days: [later[1]!, later[0]!], category: "food" },
    { status: "pending", days: [later[0]!, later[1]!], category: "food" },
    { status: "confirmed", days: [later[0]!, later[1]!], category: "tours" },
    { status: "proposed", days: [later[0]!, later[1]!], category: "food" },
    { status: "declined", days: [later[0]!, later[1]!], category: "food" },
    { status: "cancelled", days: [later[1]!, later[0]!], category: "tours" },
    { status: "unconfirmed", days: [yesterday], category: "food" },
    { status: "no_show", days: [yesterday], category: "tours" },
  ];
  const counts = Object.fromEntries(plan.map((item) => [item.status, 0])) as Record<Wanted, number>;
  let turn = 0;
  for (const item of plan) {
    // The wanted category first, then any business that takes bookings that day.
    const able = ANSWERED.has(item.status) ? bookable.filter((shop) => shop.owned) : bookable;
    const order = [
      ...able.filter((shop) => shop.category === item.category),
      ...able.filter((shop) => shop.category !== item.category),
    ];
    const rotated = order.map((_, index) => order[(index + turn) % order.length]!);
    turn += 1;
    let chosen: { shop: SeedNetworkBusiness; slot: BookingSlot } | undefined;
    for (const day of item.days) {
      for (const shop of rotated) {
        const slot = slotOn(shop, day);
        if (slot) {
          chosen = { shop, slot };
          break;
        }
      }
      if (chosen) break;
    }
    if (!chosen) continue;
    const { shop, slot } = chosen;
    const id = await insertBooking(tx, {
      business: shop,
      codeId: codeNear(shop.near)!,
      slot,
      partySize: 2 + (turn % 3),
      language: turn % 2 === 0 ? "es" : "en",
      createdAt: new Date(Math.min(slot.answerBy.getTime(), input.now.getTime()) - 26 * 3_600_000),
    });
    const who = { userId: input.businessUserId, business: shop };
    switch (item.status) {
      case "pending":
        break;
      case "confirmed":
        await moveAsBusiness(tx, who, id, { status: "confirmed" });
        break;
      case "declined":
        await moveAsBusiness(tx, who, id, { status: "declined" });
        break;
      case "proposed": {
        const other = item.days.find((day) => day !== slot.date) ?? slot.date;
        const proposal = slotOn(shop, other) ?? slot;
        await moveAsBusiness(tx, who, id, {
          status: "proposed",
          proposedDate: proposal.date,
          proposedTime: proposal.time,
          answerBy: proposal.answerBy,
          overAt: proposal.overAt,
        });
        break;
      }
      case "cancelled":
        await moveAs(tx, "guest", id, "cancelled");
        break;
      case "unconfirmed":
        await moveAs(tx, "system", id, "unconfirmed");
        break;
      case "no_show":
        await moveAsBusiness(tx, who, id, { status: "confirmed" });
        await moveAsBusiness(tx, who, id, { status: "no_show" });
        break;
    }
    counts[item.status] += 1;
  }
  return counts;
}
