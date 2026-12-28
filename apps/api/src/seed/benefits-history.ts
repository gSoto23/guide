import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  benefitCode,
  businessOffer,
  codeValidation,
  invoicePhoto,
  purchase,
  redemption,
  redemptionItem,
  souvenir,
  stay,
  type Database,
} from "@guidesk/db";
import {
  COSTA_RICA_TIME_ZONE,
  seedPurchaseDays,
  invoiceUploadKey,
  JOB_QUEUES,
  pointsForPurchase,
  previousMonthOf,
  todayIn,
  zonedTimeToInstant,
  type InvoicePhotoProcessJob,
} from "@guidesk/domain";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { SendOptions } from "../jobs/job-queue.service.js";
import { SEED_GUEST_NAMES } from "./content.js";
import { insertBooking, moveAsBusiness, slotOn } from "./bookings-history.js";
import { generator } from "./history.js";
import { invoiceJpeg } from "./invoice-image.js";
import { SEED_RESTAURANT, SEED_SHOP } from "./network-content.js";
import type { SeedNetwork, SeedNetworkBusiness } from "./network.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Draws again when a drawn code is taken; a clash is about one in 10¹¹ per code. */
const DRAW_ATTEMPTS = 5;
const PURCHASES_PER_DAY = 2;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const MINUTE_MS = 60_000;
/** 45 points for the current stay, enough for the souvenir it redeems (spec 037 FR-004). */
const CURRENT_STAY_PURCHASE_CRC = 45_500;
/** Spec 039 FR-015: every fifth earlier purchase was registered without a receipt photo. */
const WITHOUT_PHOTO_EVERY = 5;
/**
 * Spec 039 FR-015: purchases whose phone clock read before the validation, so the database raises
 * its own `device_time_odd` warning on them, as for a cashier's phone with a wrong clock.
 */
const ODD_CLOCK = new Set([2, 7]);

/**
 * Spec 031b T015 (FR-007, research R7): a Benefits code for every stay of the seeded workspace.
 * The database makes the codes of current and upcoming stays when they are inserted; past stays
 * get theirs here, drawn with the same prefix (their zone's, as Santa Teresa's `STE`, or the
 * country's outside every zone). A past stay's code reads as expired, since a code's validity
 * comes from its stay.
 */
export async function seedStayCodes(tx: Tx, workspaceId: string): Promise<void> {
  for (let attempt = 0; attempt < DRAW_ATTEMPTS; attempt += 1) {
    await tx.execute(sql`
      INSERT INTO benefit_code (workspace_id, stay_id, zone_id, code)
      SELECT s.workspace_id, s.id, p.zone_id,
             benefit_code_draw(coalesce(z.code_prefix, upper(p.country)))
      FROM stay s
      JOIN property p ON p.id = s.property_id
      LEFT JOIN zone z ON z.id = p.zone_id
      WHERE s.workspace_id = ${workspaceId}
        AND s.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM benefit_code c WHERE c.stay_id = s.id)
      ON CONFLICT DO NOTHING`);
    const { rows } = await tx.execute<{ missing: number }>(sql`
      SELECT count(*)::int AS missing FROM stay s
      WHERE s.workspace_id = ${workspaceId} AND s.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM benefit_code c WHERE c.stay_id = s.id)`);
    if (Number(rows[0]?.missing ?? 0) === 0) return;
  }
  throw new Error("Could not draw a Benefits code for every seeded stay.");
}

/** Where a purchase's share should land on «Ganancias» the day the seed runs (research R9). */
type SeedShareState = "paid" | "rollsOver" | "scheduled" | "sent" | "overdue" | "thisMonth";
const PLAN_ORDER: readonly SeedShareState[] = [
  "overdue",
  "sent",
  "paid",
  "rollsOver",
  "scheduled",
  "thisMonth",
];
/**
 * The statement each state's month needs: paid settles a share, unpaid leaves it waiting. `sent`
 * is last month's unpaid statement and `overdue` the month before's; whether last month's still
 * reads as sent depends on the run's day (`seedStatements`).
 */
const STATEMENT_FOR: Record<SeedShareState, "paid" | "unpaid" | null> = {
  paid: "paid",
  rollsOver: "paid",
  scheduled: "paid",
  sent: "unpaid",
  overdue: "unpaid",
  thisMonth: null,
};

export interface SeedPurchase {
  id: string;
  businessId: string;
  /** The workspace whose guest bought: the host's, or a synthetic account's. */
  workspaceId: string;
  state: SeedShareState;
  /** `YYYY-MM`, Costa Rica time. */
  month: string;
  totalCrc: number;
  /** Null when the cashier registered it without a photo (spec 039 FR-015). */
  invoicePhotoId: string | null;
}

export interface SeedPurchaseHistory {
  purchases: SeedPurchase[];
  paidPayoutOn: string;
  /** Older stays added so every purchase has a stay on its day. */
  addedStays: number;
  /** Bookings made here: the visit a purchase marks `came`. */
  bookings: number;
}

const ITEMS: Record<SeedNetworkBusiness["category"], readonly string[]> = {
  food: ["Casado con pescado", "Refresco natural", "Postre de la casa"],
  tours: ["Tour de medio dia", "Transporte", "Seguro de viaje"],
  souvenirs: ["Artesania pintada", "Cafe tostado 250 g", "Chocolate 70 %"],
};

/** Colones, rounded to ₡500, within the state's range (research R9: under ₡5 000 rolls over). */
const RANGES: Record<SeedShareState, readonly [number, number]> = {
  paid: [28_000, 45_000],
  rollsOver: [9_000, 20_000],
  scheduled: [12_000, 40_000],
  sent: [8_000, 30_000],
  overdue: [8_000, 30_000],
  thisMonth: [7_000, 35_000],
};

/**
 * The statement a business has for `month` (finding 23): the plan's for the last two months, paid
 * before them, none this month. `today` is the run's Costa Rica day.
 */
export function statementPlanOf(
  item: Pick<SeedNetworkBusiness, "statements">,
  month: string,
  today: string,
): "paid" | "unpaid" | "credit" | null {
  const lastMonth = previousMonthOf(today.slice(0, 7));
  if (!item.statements || month >= today.slice(0, 7)) return null;
  if (month === lastMonth) return item.statements.lastMonth;
  if (month === previousMonthOf(lastMonth)) return item.statements.monthBefore;
  return "paid";
}

/** A minute of a business's day, as an instant: within its hours, or around midday when closed. */
export function timeAt(business: SeedNetworkBusiness, day: string, random: () => number): Date {
  const [open, close] = openMinutes(business, day) ?? [11 * 60, 19 * 60];
  const minute = open + 30 + Math.floor(random() * Math.max(1, close - open - 60));
  return zonedTimeToInstant(day, clock(minute), COSTA_RICA_TIME_ZONE);
}

/**
 * One purchase as a cashier registers it (spec 031b T017): the validation of the stay's code, a
 * drawn invoice photo stored as an upload (or none), and the purchase, with the business's access
 * as the cashier. `validatedAt` is never later than half an hour before the run.
 */
export async function registerPurchase(
  tx: Tx,
  input: {
    workspaceId: string;
    business: SeedNetworkBusiness;
    code: { id: string; code: string };
    validatedAt: Date;
    totalCrc: number;
    withPhoto: boolean;
    /** The phone's clock read before the validation (spec 039 FR-015). */
    oddClock: boolean;
    bookingId?: string | null;
    random: () => number;
    storage: Pick<ObjectStoragePort, "put">;
  },
): Promise<{ id: string; invoicePhotoId: string | null }> {
  const { business, code, validatedAt, totalCrc, random } = input;
  const [offer] = await tx
    .select()
    .from(businessOffer)
    .where(
      and(eq(businessOffer.businessId, business.id), lte(businessOffer.validFrom, validatedAt)),
    )
    .orderBy(desc(businessOffer.validFrom))
    .limit(1);
  if (!offer) throw new Error(`The seeded business ${business.name} has no offer then.`);

  const [validation] = await tx
    .insert(codeValidation)
    .values({
      businessId: business.id,
      businessAccessId: business.accessId,
      benefitCodeId: code.id,
      workspaceId: input.workspaceId,
      code: code.code,
      result: "valid",
      offerId: offer.id,
      // A validation on a booked day ties the booking; the purchase then marks it `came`.
      bookingId: input.bookingId ?? null,
      createdAt: validatedAt,
    })
    .returning({ id: codeValidation.id });

  const photoId = input.withPhoto ? randomUUID() : null;
  if (photoId) {
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone: COSTA_RICA_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
    }).format(validatedAt);
    const uploadKey = invoiceUploadKey(business.id, photoId);
    const bytes = invoiceJpeg({
      business: business.name,
      issued: `${todayIn(COSTA_RICA_TIME_ZONE, validatedAt)} ${time}`,
      reference: `PRUEBA-${photoId.slice(0, 8).toUpperCase()}`,
      lines: invoiceLines(business.category, totalCrc),
      totalCrc,
    });
    await input.storage.put(uploadKey, bytes, "image/jpeg");
    await tx.insert(invoicePhoto).values({
      id: photoId,
      businessId: business.id,
      validationId: validation!.id,
      businessAccessId: business.accessId,
      declaredType: "image/jpeg",
      declaredSize: bytes.length,
      uploadKey,
      createdAt: new Date(validatedAt.getTime() + 2 * MINUTE_MS),
    });
  }

  const [row] = await tx
    .insert(purchase)
    .values({
      businessId: business.id,
      validationId: validation!.id,
      sendId: randomUUID(),
      // The guard copies the code, the offer and its rates from the validation.
      code: code.code,
      offerId: offer.id,
      guestDiscountBp: offer.guestDiscountBp,
      guideskCommissionBp: offer.guideskCommissionBp,
      hostCommissionBp: offer.hostCommissionBp,
      totalCrc,
      invoicePhotoId: photoId,
      latitude: business.pin.latitude + (random() - 0.5) * 0.0004,
      longitude: business.pin.longitude + (random() - 0.5) * 0.0004,
      accuracyM: 8 + Math.floor(random() * 20),
      deviceTime: new Date(validatedAt.getTime() + (input.oddClock ? -4 : 3) * MINUTE_MS),
      registeredBy: business.accessId,
    })
    .returning({ id: purchase.id });
  // The guard stamps the seed's own time as received; the screens that date a purchase by
  // when it arrived (Analítica, the house's month, the panel) read its own day instead. The
  // guard lets only the system change a purchase this way (migration 0058).
  await tx
    .update(purchase)
    .set({ receivedAt: new Date(validatedAt.getTime() + 3 * MINUTE_MS + 20_000) })
    .where(eq(purchase.id, row!.id));
  return { id: row!.id, invoicePhotoId: photoId };
}

/**
 * When a seeded purchase's code was checked: never later than half an hour ago, because today's
 * purchases happen before the seed runs; and a purchase of today stays on today in Costa Rica, at
 * 00:05 at the earliest, so its device time (up to 4 minutes earlier) does too (spec 045 FR-E01).
 * Run in the first minutes after midnight, those few purchases sit minutes ahead of the clock,
 * rather than falling on yesterday and leaving the business email's panel empty today.
 */
export function purchaseInstant(at: Date, now: Date, isToday: boolean): Date {
  const latest = Math.min(at.getTime(), now.getTime() - 30 * MINUTE_MS);
  if (!isToday) return new Date(latest);
  const dayStart = zonedTimeToInstant(
    todayIn(COSTA_RICA_TIME_ZONE, now),
    "00:05",
    COSTA_RICA_TIME_ZONE,
  );
  return new Date(Math.max(latest, dayStart.getTime()));
}

/** The live code of each stay of a workspace, by stay. */
export async function stayCodes(
  tx: Tx,
  workspaceId: string,
): Promise<Map<string, { id: string; code: string }>> {
  const codes = await tx.execute<{ stay_id: string; id: string; code: string }>(sql`
    SELECT stay_id, id, code FROM benefit_code
    WHERE workspace_id = ${workspaceId} AND revoked_at IS NULL`);
  return new Map(codes.rows.map((row) => [row.stay_id, { id: row.id, code: row.code }]));
}

/**
 * Spec 031b T017 (FR-007, research R7, R9): about two dozen purchases over four months at the
 * seed network, registered as `registerPurchase` does, some without a photo (spec 039 FR-015).
 * Each purchase's day comes from `seedPurchaseDays`, and its business from the statement its
 * month needs (`statementPlanOf`). Review finding 23: the business email's business also sells
 * yesterday and today, so its panel and the admin show both days.
 */
export async function seedPurchases(
  tx: Tx,
  input: {
    workspaceId: string;
    ownerId: string;
    /** The business email's account, which confirms the booked visit at the business it owns. */
    businessUserId: string;
    now: Date;
    network: SeedNetwork;
    properties: { id: string; key: SeedNetworkBusiness["near"] }[];
    /** The stay that buys today, so its guest has points to see (spec 037 FR-004). */
    currentStayId: string;
    /** Casa Brisa's current stay, which buys at the business email's business. */
    ownedStayId: string;
    storage: Pick<ObjectStoragePort, "put">;
  },
): Promise<SeedPurchaseHistory> {
  const { workspaceId, now, network } = input;
  const random = generator(`${workspaceId}:purchases`);
  const today = todayIn(COSTA_RICA_TIME_ZONE, now);
  const thisMonth = today.slice(0, 7);
  const days = seedPurchaseDays(today);
  // The businesses with an offer and statements: not the unfinished one, nor the one taken out.
  const selling = network.businesses.filter((item) => item.statements && item.offered);
  const named = (name: string) => network.businesses.find((item) => item.name === name)!;
  const owned = network.businesses.find((item) => item.owned)!;

  // Plan: the day, the business and the amount of each purchase.
  const planned: {
    day: string;
    state: SeedShareState;
    business: SeedNetworkBusiness;
    /** Set for the current stays' purchases; the others take a stay that covers their day. */
    stayId?: string;
    totalCrc?: number;
  }[] = [];
  let turn = 0;
  for (const state of PLAN_ORDER) {
    const wanted = STATEMENT_FOR[state];
    for (const day of days[state]) {
      const month = day.slice(0, 7);
      const fits = selling.filter(
        (item) => !wanted || statementPlanOf(item, month, today) === wanted,
      );
      for (let n = 0; n < PURCHASES_PER_DAY && fits.length > 0; n += 1) {
        const rotated = fits.map((_, index) => fits[(index + turn) % fits.length]!);
        turn += 1;
        // A business open that day first, so the invoice's time is within its hours.
        const business = rotated.find((item) => openMinutes(item, day) !== null) ?? rotated[0]!;
        planned.push({ day, state, business });
      }
    }
  }

  planned.push({
    day: today,
    state: "thisMonth",
    business: named(SEED_RESTAURANT),
    stayId: input.currentStayId,
    totalCrc: CURRENT_STAY_PURCHASE_CRC,
  });
  for (const day of [shiftDay(today, -1), today]) {
    planned.push({
      day,
      // Yesterday was last month on the 1st: on its unpaid statement, as the plan says.
      state: day.startsWith(thisMonth) ? "thisMonth" : "sent",
      business: owned,
      stayId: input.ownedStayId,
    });
  }

  // Each purchase needs a stay covering its day: the history's, or an older one added here.
  const stays = await tx
    .select({
      id: stay.id,
      propertyId: stay.propertyId,
      checkIn: stay.checkInDate,
      checkout: stay.checkoutDate,
    })
    .from(stay)
    .where(and(eq(stay.workspaceId, workspaceId), eq(stay.status, "active")));
  const propertyOf = (near: SeedNetworkBusiness["near"]) =>
    input.properties.find((item) => item.key === near)?.id ?? input.properties[0]!.id;
  const covering = (propertyId: string, day: string) =>
    stays.find((row) => row.propertyId === propertyId && row.checkIn <= day && day < row.checkout);
  const free = (propertyId: string, from: string, to: string) =>
    !stays.some((row) => row.propertyId === propertyId && row.checkIn < to && from < row.checkout);
  const stayFor = new Map<number, string>();
  let guest = 0;
  let addedStays = 0;
  for (const [index, item] of planned.entries()) {
    if (item.stayId) {
      stayFor.set(index, item.stayId);
      continue;
    }
    const home = propertyOf(item.business.near);
    const found =
      covering(home, item.day) ??
      input.properties.map((property) => covering(property.id, item.day)).find(Boolean);
    if (found) {
      stayFor.set(index, found.id);
      continue;
    }
    const checkIn = shiftDay(item.day, -1);
    const checkout = shiftDay(item.day, 2);
    const propertyId =
      [home, ...input.properties.map((property) => property.id)].find((id) =>
        free(id, checkIn, checkout),
      ) ?? home;
    const [row] = await tx
      .insert(stay)
      .values({
        workspaceId,
        propertyId,
        source: "manual",
        checkInDate: checkIn,
        checkoutDate: checkout,
        channel: "Directo",
        guestCount: 2,
        guestName: SEED_GUEST_NAMES[guest % SEED_GUEST_NAMES.length]!,
        guestDetailsSource: "host",
        createdBy: input.ownerId,
      })
      .returning({ id: stay.id });
    guest += 1;
    addedStays += 1;
    stays.push({ id: row!.id, propertyId, checkIn, checkout });
    stayFor.set(index, row!.id);
  }
  await seedStayCodes(tx, workspaceId);
  const codeOf = await stayCodes(tx, workspaceId);

  // One purchase comes from a booking (T018): the latest before today at the business the business
  // email owns, which confirms it, so the booking reads `came`.
  const visit = planned
    .map((item, index) => ({
      index,
      slot:
        item.day < today && item.business.owned && !item.stayId
          ? slotOn(item.business, item.day)
          : null,
    }))
    .filter((entry) => entry.slot !== null)
    .sort((a, b) => planned[b.index]!.day.localeCompare(planned[a.index]!.day))[0];

  const purchases: SeedPurchase[] = [];
  for (const [index, item] of planned.entries()) {
    const code = codeOf.get(stayFor.get(index)!)!;
    const { business } = item;
    const [low, high] = RANGES[item.state];
    const totalCrc = item.totalCrc ?? Math.round((low + random() * (high - low)) / 500) * 500;
    const slot = visit?.index === index ? visit.slot : null;
    // Within the business's hours; a booked visit pays after its time, or two hours after opening.
    const at = slot
      ? new Date(
          slot.time
            ? slot.overAt.getTime() + 40 * MINUTE_MS
            : slot.answerBy.getTime() + 120 * MINUTE_MS,
        )
      : timeAt(business, item.day, random);
    const validatedAt = purchaseInstant(at, now, item.day === today);
    let bookingId: string | null = null;
    if (slot) {
      bookingId = await insertBooking(tx, {
        business,
        codeId: code.id,
        slot,
        partySize: 2,
        language: "es",
        createdAt: new Date(slot.answerBy.getTime() - 2 * 86_400_000),
      });
      await moveAsBusiness(tx, { userId: input.businessUserId, business }, bookingId, {
        status: "confirmed",
      });
    }
    const row = await registerPurchase(tx, {
      workspaceId,
      business,
      code,
      validatedAt,
      totalCrc,
      withPhoto: item.stayId !== undefined || index % WITHOUT_PHOTO_EVERY !== 4,
      oddClock: ODD_CLOCK.has(index),
      bookingId,
      random,
      storage: input.storage,
    });
    purchases.push({
      id: row.id,
      businessId: business.id,
      workspaceId,
      state: item.state,
      month: item.day.slice(0, 7),
      totalCrc,
      invoicePhotoId: row.invoicePhotoId,
    });
  }
  return {
    purchases,
    paidPayoutOn: days.paidPayoutOn,
    addedStays,
    bookings: visit ? 1 : 0,
  };
}

/**
 * Review finding 5 and the provider drawings: two guests showed their codes at the business email's
 * business in the last hours and the cashier has not registered their purchases yet, so «Falta
 * registrar» lists two different codes. They leave the list a day after the run, as any does.
 */
export async function seedPendingValidations(
  tx: Tx,
  input: { workspaceId: string; network: SeedNetwork; stayIds: readonly string[]; now: Date },
): Promise<void> {
  const owned = input.network.businesses.find((item) => item.owned)!;
  const codeOf = await stayCodes(tx, input.workspaceId);
  const [offer] = await tx
    .select({ id: businessOffer.id })
    .from(businessOffer)
    .where(and(eq(businessOffer.businessId, owned.id), lte(businessOffer.validFrom, input.now)))
    .orderBy(desc(businessOffer.validFrom))
    .limit(1);
  if (!offer) return;
  for (const [index, stayId] of input.stayIds.entries()) {
    const code = codeOf.get(stayId);
    if (!code) continue;
    await tx.insert(codeValidation).values({
      businessId: owned.id,
      businessAccessId: owned.accessId,
      benefitCodeId: code.id,
      workspaceId: input.workspaceId,
      code: code.code,
      result: "valid",
      offerId: offer.id,
      createdAt: new Date(input.now.getTime() - (100 - 55 * index) * MINUTE_MS),
    });
  }
}

/**
 * Admin drawing 06: last month a guest swapped points for souvenirs at the shop and bought nothing
 * there, so its statement is a credit and Guidesk pays the shop. Each redemption follows its own
 * validation, as a cashier's does; the database dates both now, so they are moved to `day`. The
 * points come from the stay's own purchase that day.
 */
export async function seedCreditRedemptions(
  tx: Tx,
  input: {
    workspaceId: string;
    network: SeedNetwork;
    code: { id: string; code: string };
    day: string;
    /** The souvenirs, by name, in order. */
    souvenirs: readonly string[];
  },
): Promise<void> {
  const shop = input.network.businesses.find((item) => item.name === SEED_SHOP)!;
  const [offer] = await tx
    .select({ id: businessOffer.id })
    .from(businessOffer)
    .where(eq(businessOffer.businessId, shop.id))
    .orderBy(businessOffer.validFrom)
    .limit(1);
  for (const [index, name] of input.souvenirs.entries()) {
    const gift = shop.souvenirs.find((item) => item.name === name)!;
    const [validation] = await tx
      .insert(codeValidation)
      .values({
        businessId: shop.id,
        businessAccessId: shop.accessId,
        benefitCodeId: input.code.id,
        workspaceId: input.workspaceId,
        code: input.code.code,
        result: "valid",
        offerId: offer!.id,
        createdAt: sql`now() - interval '5 minutes'`,
      })
      .returning({ id: codeValidation.id });
    const [cost] = await tx
      .select({ points: souvenir.points, costCrc: souvenir.costCrc })
      .from(souvenir)
      .where(eq(souvenir.id, gift.id));
    const [row] = await tx
      .insert(redemption)
      .values({
        businessId: shop.id,
        validationId: validation!.id,
        businessAccessId: shop.accessId,
        code: input.code.code,
        points: cost!.points,
        costCrc: cost!.costCrc,
      })
      .returning({ id: redemption.id });
    await tx.insert(redemptionItem).values({
      redemptionId: row!.id,
      souvenirId: gift.id,
      name: gift.name,
      points: cost!.points,
      costCrc: cost!.costCrc,
    });
    const at = zonedTimeToInstant(input.day, clock(15 * 60 + 20 * index), COSTA_RICA_TIME_ZONE);
    await tx
      .update(codeValidation)
      .set({ createdAt: new Date(at.getTime() - 2 * MINUTE_MS) })
      .where(eq(codeValidation.id, validation!.id));
    await tx.update(redemption).set({ createdAt: at }).where(eq(redemption.id, row!.id));
  }
}

/**
 * Spec 037 FR-004: the current stay swaps some of today's points for the cheapest souvenir of the
 * shop near it, with its own validation, as a cashier does. The database dates a redemption itself,
 * so the validation is dated from the same clock.
 */
export async function seedRedemption(
  tx: Tx,
  input: { workspaceId: string; network: SeedNetwork; stayId: string },
): Promise<void> {
  const shop = input.network.businesses.find((item) => item.name === SEED_SHOP)!;
  const [code] = await tx
    .select({ id: benefitCode.id, code: benefitCode.code })
    .from(benefitCode)
    .where(and(eq(benefitCode.stayId, input.stayId), isNull(benefitCode.revokedAt)));
  const [gift] = await tx
    .select({
      id: souvenir.id,
      name: souvenir.name,
      points: souvenir.points,
      costCrc: souvenir.costCrc,
    })
    .from(souvenir)
    .where(and(eq(souvenir.shopId, shop.id), eq(souvenir.active, true)))
    .orderBy(souvenir.points)
    .limit(1);
  const [offer] = await tx
    .select({ id: businessOffer.id })
    .from(businessOffer)
    .where(and(eq(businessOffer.businessId, shop.id), lte(businessOffer.validFrom, sql`now()`)))
    .orderBy(desc(businessOffer.validFrom))
    .limit(1);
  // Staff can take the seed shop's souvenirs away or raise their points; then there is no redemption.
  if (!code || !gift || !offer || gift.points > pointsForPurchase(CURRENT_STAY_PURCHASE_CRC))
    return;
  const [validation] = await tx
    .insert(codeValidation)
    .values({
      businessId: shop.id,
      businessAccessId: shop.accessId,
      benefitCodeId: code.id,
      workspaceId: input.workspaceId,
      code: code.code,
      result: "valid",
      offerId: offer.id,
      createdAt: sql`now() - interval '5 minutes'`,
    })
    .returning({ id: codeValidation.id });
  const [row] = await tx
    .insert(redemption)
    .values({
      businessId: shop.id,
      validationId: validation!.id,
      businessAccessId: shop.accessId,
      code: code.code,
      points: gift.points,
      costCrc: gift.costCrc,
    })
    .returning({ id: redemption.id });
  await tx.insert(redemptionItem).values({
    redemptionId: row!.id,
    souvenirId: gift.id,
    name: gift.name,
    points: gift.points,
    costCrc: gift.costCrc,
  });
}

/** The business's first opening and last closing on `day`, in minutes; null when closed. */
function openMinutes(business: SeedNetworkBusiness, day: string): [number, number] | null {
  const weekday = WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;
  const ranges = business.hours[weekday];
  if (ranges.length === 0) return null;
  const minutes = (clockText: string) => {
    const [hours, mins] = clockText.split(":").map(Number) as [number, number];
    return hours * 60 + mins;
  };
  return [minutes(ranges[0]!.open), minutes(ranges[ranges.length - 1]!.close)];
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The queue the invoice photos go to; the API's job queue in production. */
export interface PhotoQueue {
  send(queue: string, data: object, options?: SendOptions): Promise<string | null>;
}

/**
 * After the seed commits: each invoice photo goes to `processing` and the worker gets it once, with
 * the options a cashier's photo gets (`InvoicePhotosService.process`).
 */
export async function queueInvoicePhotos(
  db: Database,
  jobs: PhotoQueue,
  photoIds: readonly string[],
): Promise<void> {
  if (photoIds.length === 0) return;
  const changed = await db
    .update(invoicePhoto)
    .set({ status: "processing" })
    .where(and(inArray(invoicePhoto.id, [...photoIds]), eq(invoicePhoto.status, "uploading")))
    .returning({ id: invoicePhoto.id });
  for (const row of changed) {
    await jobs.send(
      JOB_QUEUES.invoicePhotoProcess,
      { photoId: row.id } satisfies InvoicePhotoProcessJob,
      {
        singletonKey: row.id,
        retryLimit: 8,
        retryDelay: 10,
        retryBackoff: true,
        expireInSeconds: 300,
      },
    );
  }
}

/** Three lines that add up to the total, in ₡500 steps. */
function invoiceLines(category: SeedNetworkBusiness["category"], totalCrc: number) {
  const [first, second, third] = ITEMS[category];
  const a = Math.round((totalCrc * 0.6) / 500) * 500;
  const b = Math.round((totalCrc * 0.25) / 500) * 500;
  return [
    { label: first!, amountCrc: a },
    { label: second!, amountCrc: b },
    { label: third!, amountCrc: totalCrc - a - b },
  ];
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
