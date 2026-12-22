import { and, asc, desc, eq, inArray, isNull, lte, gt } from "drizzle-orm";
import {
  auditWarning,
  benefitCode,
  missingPurchaseReport,
  purchase,
  purchaseReview,
  stay,
  type Database,
} from "@guidesk/db";
import { COSTA_RICA_TIME_ZONE, todayIn } from "@guidesk/domain";
import type { SeedPurchaseHistory } from "./benefits-history.js";
import type { SeedNetwork, SeedNetworkBusiness } from "./network.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const DAY_MS = 86_400_000;
/** Staff check the oldest purchases first: these many read «Correcta». */
const REVIEWED_CORRECT = 4;

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Spec 039 FR-015: what staff find in the audit (spec 033): a guest's missing-purchase report
 * waiting and one staff closed, the phone-clock warnings the database raised on the seeded
 * purchases with one of them reviewed, and staff's reviews of the oldest purchases, one asking the
 * business about a purchase registered without a photo. Staff's rows carry the staff account.
 */
export async function seedAudit(
  tx: Tx,
  input: {
    workspaceId: string;
    network: SeedNetwork;
    history: SeedPurchaseHistory;
    properties: { id: string; key: SeedNetworkBusiness["near"] }[];
    now: Date;
    staffUserId: string;
  },
): Promise<void> {
  const { workspaceId, network, now, staffUserId } = input;
  const today = todayIn(COSTA_RICA_TIME_ZONE, now);
  const named = (name: string) => network.businesses.find((item) => item.name === name)!;
  const houseOf = (key: SeedNetworkBusiness["near"]) =>
    input.properties.find((item) => item.key === key)!.id;

  // The codes of a house's current stay and of its last stay that ended a week ago or more.
  const codeOf = async (propertyId: string, current: boolean) => {
    const [row] = await tx
      .select({ id: benefitCode.id })
      .from(benefitCode)
      .innerJoin(stay, eq(stay.id, benefitCode.stayId))
      .where(
        and(
          eq(stay.propertyId, propertyId),
          isNull(benefitCode.revokedAt),
          current
            ? and(lte(stay.checkInDate, today), gt(stay.checkoutDate, today))
            : lte(stay.checkoutDate, shiftDay(today, -7)),
        ),
      )
      .orderBy(desc(stay.checkInDate))
      .limit(1);
    return row!.id;
  };
  // Admin drawing 01: Casa Brisa's guest says the coffee shop didn't register a purchase of about
  // ₡12 000; the tour company's missing purchase from Loft Escazú's guest was closed earlier.
  await tx.insert(missingPurchaseReport).values([
    {
      workspaceId,
      benefitCodeId: await codeOf(houseOf("brisa"), true),
      businessId: named("Café y Cacao La Loma").id,
      purchaseDate: shiftDay(today, -1),
      approxAmountCrc: 12_000,
      note: "Compramos café y chocolate, y no nos pidieron el código.",
      createdAt: new Date(now.getTime() - 5 * 3_600_000),
    },
    {
      workspaceId,
      benefitCodeId: await codeOf(houseOf("loft"), false),
      businessId: named("Bosque Nuboso Tours").id,
      purchaseDate: shiftDay(today, -12),
      approxAmountCrc: 18_500,
      note: "Hicimos el tour del bosque y la compra no aparece.",
      status: "reviewed",
      reviewedBy: staffUserId,
      reviewedAt: new Date(now.getTime() - 9 * DAY_MS),
      reviewNote: "El comercio no la registró; se le recordó pedir el código.",
      createdAt: new Date(now.getTime() - 10 * DAY_MS),
    },
  ]);

  // The warnings the purchase guard raised for the phones with a wrong clock: staff checked the
  // first one.
  const ids = input.history.purchases.map((item) => item.id);
  const [warning] = await tx
    .select({ id: auditWarning.id, createdAt: auditWarning.createdAt })
    .from(auditWarning)
    .where(and(inArray(auditWarning.purchaseId, ids), eq(auditWarning.rule, "device_time_odd")))
    .orderBy(asc(auditWarning.createdAt))
    .limit(1);
  if (warning) {
    await tx
      .update(auditWarning)
      .set({
        status: "reviewed",
        reviewedBy: staffUserId,
        reviewedAt: now,
        note: "El teléfono de la caja tenía la hora atrasada; la compra está bien.",
      })
      .where(eq(auditWarning.id, warning.id));
  }

  // Staff's reviews: the oldest purchases with a photo are correct, and the oldest without one
  // gets a question for the business.
  const purchases = await tx
    .select({
      id: purchase.id,
      receivedAt: purchase.receivedAt,
      invoicePhotoId: purchase.invoicePhotoId,
    })
    .from(purchase)
    .where(inArray(purchase.id, ids))
    .orderBy(asc(purchase.receivedAt));
  const reviewedAt = (receivedAt: Date) =>
    new Date(Math.min(receivedAt.getTime() + DAY_MS, now.getTime()));
  const correct = purchases.filter((row) => row.invoicePhotoId).slice(0, REVIEWED_CORRECT);
  const asked = purchases.find((row) => !row.invoicePhotoId);
  await tx.insert(purchaseReview).values([
    ...correct.map((row) => ({
      purchaseId: row.id,
      status: "correct" as const,
      reviewedBy: staffUserId,
      reviewedAt: reviewedAt(row.receivedAt),
    })),
    ...(asked
      ? [
          {
            purchaseId: asked.id,
            status: "clarification" as const,
            question: "¿Pueden enviarnos la factura de esta compra? Se registró sin foto.",
            reviewedBy: staffUserId,
            reviewedAt: reviewedAt(asked.receivedAt),
          },
        ]
      : []),
  ]);
}
