import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import {
  accountMonthBill,
  chatUsageDaily,
  chargeWithAttempts,
  closeAttempt,
  createGuideForProperty,
  membership,
  openAttempt,
  payoutDetails,
  planCharge,
  planChargeLine,
  planUsageNotice,
  property,
  propertyPlanChange,
  putCardOnFile,
  stay,
  user,
  workspace,
  type Database,
} from "@guidesk/db";
import {
  BILLING_CURRENCY,
  COSTA_RICA_TIME_ZONE,
  MissingHolidayYear,
  monthBounds,
  payableDay,
  payoutDateOn,
  payoutHint,
  previousMonthOf,
  todayIn,
  zonedTimeToInstant,
  type PayoutMethod,
  type Plan,
} from "@guidesk/domain";
import { SIMULATED_CARDS, type ObjectStoragePort, type SimulatedCard } from "@guidesk/integrations";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import {
  registerPurchase,
  seedCreditRedemptions,
  seedStayCodes,
  statementPlanOf,
  stayCodes,
  timeAt,
  type SeedPurchase,
} from "./benefits-history.js";
import { simulatorAddress } from "./addresses.js";
import { generator } from "./history.js";
import { SEED_PAUSED_SOUVENIR, SEED_RESTAURANT, SEED_ZONES } from "./network-content.js";
import type { SeedNetwork, SeedNetworkBusiness } from "./network.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const DAY_MS = 86_400_000;
/** As old as the seeded host's workspace, so last month is billed in full. */
const CREATED_DAYS_AGO = 75;

/**
 * The synthetic host accounts (review finding 23): the states of «Pagos» and «Cuentas» that must
 * never touch the seeded host's workspace or the public example (a failed card or a reached cap
 * would change what the founder tests there). Every name says «prueba»; every owner's email is a
 * mailbox simulator address (`simulatorAddress`), so whatever the stage sends them is taken as
 * delivered and nobody reads it. With no password or passkey, and no inbox for the emailed code,
 * nobody signs in to these accounts.
 */
interface SyntheticAccount {
  slug: string;
  workspace: string;
  owner: string;
  houses: { name: string; plan: Plan }[];
  /** Where the houses are: their guests buy in that town. */
  town: "santaTeresa" | "laFortuna";
  /** The simulated card on file (spec 034b): Visa •••• 4242 pays, Mastercard •••• 0002 declines. */
  card: SimulatedCard | null;
  payout: { method: PayoutMethod; number: string } | null;
  /** This month's AI replies. */
  replies: number;
  /**
   * The shares due on the next payout: `settled` at businesses that paid their statements (ready,
   * or missing details without payout details), `waiting` at the one that has not paid.
   */
  earnings: { kind: "settled" | "waiting"; purchases: number; totalCrc: number } | null;
}

export const SYNTHETIC_ACCOUNTS: readonly SyntheticAccount[] = [
  {
    slug: "bosque",
    workspace: "Casas del Bosque (prueba)",
    owner: "Anfitrión de prueba · Bosque",
    houses: [
      { name: "Casa Roble (prueba)", plan: "business" },
      { name: "Casa Cedro (prueba)", plan: "pro" },
      { name: "Casa Guaba (prueba)", plan: "pro" },
    ],
    town: "santaTeresa",
    card: "approved",
    payout: { method: "iban", number: "CR00000000000000000001" },
    replies: 312,
    earnings: { kind: "settled", purchases: 3, totalCrc: 70_000 },
  },
  {
    slug: "colibri",
    workspace: "Villas Colibrí (prueba)",
    owner: "Anfitrión de prueba · Colibrí",
    houses: [
      { name: "Villa Colibrí 1 (prueba)", plan: "pro" },
      { name: "Villa Colibrí 2 (prueba)", plan: "pro" },
    ],
    town: "santaTeresa",
    card: "approved",
    payout: { method: "sinpe_movil", number: "88880008" },
    replies: 96,
    earnings: { kind: "settled", purchases: 3, totalCrc: 45_000 },
  },
  {
    slug: "tucan",
    workspace: "Casa Tucán (prueba)",
    owner: "Anfitrión de prueba · Tucán",
    houses: [{ name: "Casa Tucán (prueba)", plan: "pro" }],
    town: "laFortuna",
    card: "approved",
    payout: { method: "iban", number: "CR00000000000000000071" },
    replies: 64,
    earnings: { kind: "waiting", purchases: 3, totalCrc: 40_000 },
  },
  {
    slug: "tope",
    workspace: "Cabaña al tope (prueba)",
    owner: "Anfitrión de prueba · Tope",
    houses: [{ name: "Cabaña al tope (prueba)", plan: "free" }],
    town: "santaTeresa",
    card: null,
    payout: null,
    // The Free house's 50 replies: «Llegó al tope» (admin drawing 08).
    replies: 50,
    earnings: { kind: "settled", purchases: 2, totalCrc: 55_000 },
  },
  {
    slug: "sol",
    workspace: "Cabinas Sol (prueba)",
    owner: "Anfitrión de prueba · Sol",
    houses: [
      { name: "Cabina Sol 1 (prueba)", plan: "pro" },
      { name: "Cabina Sol 2 (prueba)", plan: "pro" },
    ],
    town: "santaTeresa",
    card: "declined",
    payout: null,
    replies: 38,
    earnings: null,
  },
];

/** The owner's address of a synthetic account: the simulator's, labeled with the account's slug. */
export function syntheticEmail(slug: string): string {
  return simulatorAddress(slug);
}

/** Last month's points that become the souvenir shop's credit (admin drawing 06). */
const CREDIT_PURCHASE_CRC = 125_000;
/** The souvenirs swapped for them: ₡6 000 and ₡3 500 that Guidesk pays the shop. */
const CREDIT_SOUVENIRS = [SEED_PAUSED_SOUVENIR, "Taza pintada a mano"] as const;

/** A day's pin in the town, spread a little so each house has its own. */
function pinIn(town: SyntheticAccount["town"], index: number) {
  const center = SEED_ZONES[town].center;
  return {
    latitude: center.latitude + 0.004 * ((index % 3) - 1),
    longitude: center.longitude + 0.004 * (Math.floor(index / 3) - 0.5),
  };
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysOf(month: string): string[] {
  const days: string[] = [];
  for (let day = `${month}-01`; day.startsWith(month); day = shiftDay(day, 1)) days.push(day);
  return days;
}

/** True when the share of a purchase made on `day` is due on the payout of `next` or before. */
function dueBy(day: string, next: string): boolean {
  try {
    return payoutDateOn(payableDay(day)) <= next;
  } catch (error) {
    if (error instanceof MissingHolidayYear) return false;
    throw error;
  }
}

/**
 * True when a synthetic account's workspace already exists: the stage was seeded, by this seed or
 * by one whose owners had other addresses.
 */
export async function syntheticAccountsExist(tx: Tx): Promise<boolean> {
  const [row] = await tx
    .select({ id: workspace.id })
    .from(workspace)
    .where(
      inArray(
        workspace.name,
        SYNTHETIC_ACCOUNTS.map((item) => item.workspace),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Review finding 23: five synthetic host accounts beside the seeded host's, each with its owner,
 * houses and plan days, and what «Pagos» and «Cuentas» show for it: shares ready to pay, missing
 * payout details, waiting for a business; a paid month on a Visa, a declined Mastercard with its
 * next try, and a Free house at its reply cap. One guest's points last month become the souvenir
 * shop's credit. Returns the purchases, for the statements.
 */
export async function seedSyntheticAccounts(
  tx: Tx,
  vault: Vault,
  input: {
    network: SeedNetwork;
    now: Date;
    staffUserId: string;
    storage: Pick<ObjectStoragePort, "put">;
  },
): Promise<{ purchases: SeedPurchase[]; workspaceIds: string[] }> {
  const { network, now } = input;
  const today = todayIn(COSTA_RICA_TIME_ZONE, now);
  const createdAt = new Date(now.getTime() - CREATED_DAYS_AGO * DAY_MS);
  const createdOn = todayIn(COSTA_RICA_TIME_ZONE, createdAt);
  const lastMonth = previousMonthOf(today.slice(0, 7));
  const next = payoutDateOn(today);
  // Days of the last two months whose shares are due on the next payout.
  const dueDays = [...daysOf(previousMonthOf(lastMonth)), ...daysOf(lastMonth)].filter((day) =>
    dueBy(day, next),
  );
  const selling = network.businesses.filter((item) => item.statements && item.offered);
  const purchases: SeedPurchase[] = [];
  const workspaceIds: string[] = [];

  for (const [accountIndex, account] of SYNTHETIC_ACCOUNTS.entries()) {
    const random = generator(`synthetic:${account.slug}:${today}`);
    const ownerId = randomBytes(24).toString("base64url");
    await tx.insert(user).values({
      id: ownerId,
      name: account.owner,
      email: syntheticEmail(account.slug),
      // Nobody can receive this address's code, and nothing marks it verified.
      emailVerified: false,
      createdAt,
      updatedAt: createdAt,
    });
    const workspaceId = randomUUID();
    workspaceIds.push(workspaceId);
    await tx.insert(workspace).values({
      id: workspaceId,
      name: account.workspace,
      createdBy: ownerId,
      createdAt,
    });
    await tx.insert(membership).values({ workspaceId, userId: ownerId, role: "owner" });

    const houseIds: string[] = [];
    for (const [index, house] of account.houses.entries()) {
      const pin = pinIn(account.town, accountIndex * 3 + index);
      const [row] = await tx
        .insert(property)
        .values({
          workspaceId,
          plan: house.plan,
          name: house.name,
          addressLine1: `${100 * (index + 1)} m de la plaza`,
          city: SEED_ZONES[account.town].name,
          latitude: pin.latitude,
          longitude: pin.longitude,
          country: "CR",
          timeZone: COSTA_RICA_TIME_ZONE,
          checkInTime: "15:00",
          checkoutTime: "11:00",
          maxGuests: 4,
          guideLanguages: ["es"],
          setupStatus: "ready",
          source: "manual",
          createdBy: ownerId,
          createdAt,
        })
        .returning({ id: property.id });
      houseIds.push(row!.id);
      await createGuideForProperty(tx, {
        workspaceId,
        propertyId: row!.id,
        guideLanguages: ["es"],
      });
    }
    // Each house on its plan since the account began (the monthly bill reads these days).
    await tx.delete(propertyPlanChange).where(eq(propertyPlanChange.workspaceId, workspaceId));
    await tx.insert(propertyPlanChange).values(
      account.houses.map((house, index) => ({
        propertyId: houseIds[index]!,
        workspaceId,
        day: createdOn,
        plan: house.plan,
        activeAfter: true,
      })),
    );

    if (account.payout) {
      const details = {
        number: account.payout.number,
        holderName: account.owner,
        holderId: `10000000${accountIndex + 1}`,
      };
      const sealed = await vault.encrypt(
        createDataKeyStore(tx),
        { workspaceId, table: "payout_details", column: "details_ciphertext", rowId: workspaceId },
        JSON.stringify(details),
      );
      await tx.insert(payoutDetails).values({
        workspaceId,
        method: account.payout.method,
        detailsCiphertext: sealed.ciphertext,
        dataKeyId: sealed.dataKeyId,
        hint: payoutHint(account.payout.method, account.payout.number),
        changedBy: ownerId,
      });
    }

    if (account.card) {
      await seedCard(tx, vault, {
        workspaceId,
        ownerId,
        card: account.card,
        email: syntheticEmail(account.slug),
      });
      await seedCharge(tx, { workspaceId, card: account.card, now });
    }

    if (account.replies > 0) {
      await tx.insert(chatUsageDaily).values({
        workspaceId,
        propertyId: houseIds[0]!,
        day: today,
        replies: account.replies,
      });
      // The usage emails of the account's limit were claimed, so the worker sends none.
      if (account.card === null) {
        await tx
          .insert(planUsageNotice)
          .values(
            [80, 100].map((threshold) => ({
              workspaceId,
              month: monthBounds(now).firstDay,
              threshold,
            })),
          )
          .onConflictDoNothing();
      }
    }

    // The shares: stays on the purchase days, and their codes.
    const earning = account.earnings;
    const days: { day: string; business: SeedNetworkBusiness }[] = [];
    if (earning) {
      const candidates = dueDays.flatMap((day) => {
        // The town's businesses: Santa Teresa's are near Casa Brisa, La Fortuna's near the loft.
        const near = account.town === "santaTeresa" ? "brisa" : "loft";
        const fits = selling.filter((item) => {
          const plan = statementPlanOf(item, day.slice(0, 7), today);
          return item.near === near && plan === (earning.kind === "waiting" ? "unpaid" : "paid");
        });
        return fits.map((business) => ({ day, business }));
      });
      for (let n = 0; n < earning.purchases && candidates.length > 0; n += 1) {
        const pick = candidates[(accountIndex * 7 + n * 5) % candidates.length]!;
        days.push(pick);
      }
    }
    // Villas Colibrí's guest last month: a big dinner, then two souvenirs at the shop.
    const credit =
      account.slug === "colibri"
        ? daysOf(lastMonth).find(
            (day) => day < today && new Date(`${day}T12:00:00Z`).getUTCDay() !== 0,
          )
        : undefined;
    const restaurant = network.businesses.find((item) => item.name === SEED_RESTAURANT)!;
    if (credit) days.push({ day: credit, business: restaurant });

    const stayOf = new Map<string, string>();
    for (const [index, entry] of days.entries()) {
      if (stayOf.has(entry.day)) continue;
      const [row] = await tx
        .insert(stay)
        .values({
          workspaceId,
          propertyId: houseIds[index % houseIds.length]!,
          source: "manual",
          checkInDate: shiftDay(entry.day, -1),
          checkoutDate: shiftDay(entry.day, 2),
          channel: "Directo",
          guestCount: 2,
          createdBy: ownerId,
          createdAt: zonedTimeToInstant(shiftDay(entry.day, -10), "10:00", COSTA_RICA_TIME_ZONE),
        })
        .returning({ id: stay.id });
      stayOf.set(entry.day, row!.id);
    }
    if (days.length === 0) continue;
    await seedStayCodes(tx, workspaceId);
    const codes = await stayCodes(tx, workspaceId);
    for (const entry of days) {
      const isCredit = entry.day === credit && entry.business.id === restaurant.id;
      const totalCrc = isCredit ? CREDIT_PURCHASE_CRC : earning!.totalCrc;
      const validatedAt = isCredit
        ? zonedTimeToInstant(entry.day, "13:00", COSTA_RICA_TIME_ZONE)
        : timeAt(entry.business, entry.day, random);
      const code = codes.get(stayOf.get(entry.day)!)!;
      const row = await registerPurchase(tx, {
        workspaceId,
        business: entry.business,
        code,
        validatedAt,
        totalCrc,
        withPhoto: true,
        oddClock: false,
        random,
        storage: input.storage,
      });
      purchases.push({
        id: row.id,
        businessId: entry.business.id,
        workspaceId,
        state: dueBy(entry.day, next) ? "rollsOver" : "scheduled",
        month: entry.day.slice(0, 7),
        totalCrc,
        invoicePhotoId: row.invoicePhotoId,
      });
      if (isCredit) {
        await seedCreditRedemptions(tx, {
          workspaceId,
          network,
          code,
          day: entry.day,
          souvenirs: CREDIT_SOUVENIRS,
        });
      }
    }
  }
  return { purchases, workspaceIds };
}

/**
 * A card on file from the simulated gateway, stored as `CardsService` stores a confirmed one (spec
 * 034b): the adapter's token and the email sealed by the vault, the adapter's brand and last four
 * digits, and the «card added» event. Only for a stage that runs the simulated provider.
 */
export async function seedCard(
  tx: Tx,
  vault: Vault,
  input: { workspaceId: string; ownerId: string; card: SimulatedCard; email: string },
): Promise<void> {
  const id = randomUUID();
  const token = `sim_${input.card}_${randomBytes(12).toString("hex")}`;
  const sealed = await vault.encrypt(
    createDataKeyStore(tx),
    { workspaceId: input.workspaceId, table: "plan_card", column: "token_ciphertext", rowId: id },
    JSON.stringify({ token, email: input.email }),
  );
  await putCardOnFile(tx, {
    id,
    workspaceId: input.workspaceId,
    provider: "simulated",
    tokenCiphertext: sealed.ciphertext,
    dataKeyId: sealed.dataKeyId,
    brand: SIMULATED_CARDS[input.card].brand,
    last4: SIMULATED_CARDS[input.card].last4,
    expiresMonth: null,
    addedBy: input.ownerId,
  });
}

/**
 * The last month that ended before yesterday, charged as the billing job does (spec 034b): its
 * bill and lines, and one scheduled try yesterday morning. Visa pays it; Mastercard declines it,
 * so the month waits for its next try (admin drawing 01: «próximo intento»).
 */
async function seedCharge(
  tx: Tx,
  input: { workspaceId: string; card: SimulatedCard; now: Date },
): Promise<void> {
  const yesterday = shiftDay(todayIn(COSTA_RICA_TIME_ZONE, input.now), -1);
  const month = previousMonthOf(yesterday.slice(0, 7));
  const bill = await accountMonthBill(tx, input.workspaceId, month);
  if (bill.totalCents <= 0) return;
  const tried = new Date(
    Math.min(
      zonedTimeToInstant(yesterday, "08:00", COSTA_RICA_TIME_ZONE).getTime(),
      input.now.getTime() - 60 * 60_000,
    ),
  );
  const at = { now: tried, today: todayIn(COSTA_RICA_TIME_ZONE, tried) };
  const [created] = await tx
    .insert(planCharge)
    .values({
      workspaceId: input.workspaceId,
      month,
      currency: BILLING_CURRENCY,
      totalCents: bill.totalCents,
      nextAttemptOn: at.today,
      createdAt: tried,
    })
    .returning({ id: planCharge.id });
  const names = await tx
    .select({ id: property.id, name: property.name })
    .from(property)
    .where(eq(property.workspaceId, input.workspaceId));
  await tx.insert(planChargeLine).values(
    bill.lines.map((line) => ({
      chargeId: created!.id,
      propertyName: names.find((house) => house.id === line.propertyId)?.name ?? "",
      ...line,
    })),
  );
  const charge = await chargeWithAttempts(tx, created!.id, true);
  const { attempt } = await openAttempt(tx, charge!, "scheduled", at);
  const opened = await chargeWithAttempts(tx, created!.id, true);
  await closeAttempt(
    tx,
    opened!,
    attempt,
    input.card === "approved"
      ? { result: "paid", reference: `SIM-${attempt.orderNumber}` }
      : { result: "declined", code: "51" },
    at,
  );
}
