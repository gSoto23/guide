import { eq } from "drizzle-orm";
import type { Database } from "../client.js";
import { simulatedGatewayOrder } from "../schema/billing.js";

/**
 * The simulated gateway's memory in the database (spec 034b research R3): the API and the worker
 * are two processes. It fits `SimulatedGatewayStore` in `@guidesk/integrations`.
 */
export function simulatedGatewayStore(db: Database) {
  return {
    async add(order: {
      orderNumber: string;
      amountCents: number;
      currency: string;
      outcome: "paid" | "declined";
      answersAt: Date;
    }): Promise<boolean> {
      const added = await db
        .insert(simulatedGatewayOrder)
        .values(order)
        .onConflictDoNothing()
        .returning({ orderNumber: simulatedGatewayOrder.orderNumber });
      return added.length === 1;
    },
    async find(orderNumber: string) {
      const [order] = await db
        .select()
        .from(simulatedGatewayOrder)
        .where(eq(simulatedGatewayOrder.orderNumber, orderNumber))
        .limit(1);
      return order ?? null;
    },
  };
}
