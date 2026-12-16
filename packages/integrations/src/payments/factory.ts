import { createHmac } from "node:crypto";
import type { IntegrationSettings } from "../settings.js";
import type { PaymentPort } from "./port.js";
import { SimulatedPaymentAdapter, type SimulatedGatewayStore } from "./simulated.adapter.js";
import { TilopayAdapter } from "./tilopay.adapter.js";

/**
 * The payment gateway the settings name (spec 034b FR-026, FR-027). The simulated one signs with a
 * key derived from a secret that the API and the worker share.
 */
export function createPaymentAdapter(
  settings: IntegrationSettings,
  options: { pagesUrl: string; store: SimulatedGatewayStore },
): PaymentPort {
  if (settings.payments.mode === "tilopay") return new TilopayAdapter(settings.payments);
  const key = createHmac("sha256", settings.feedUrlPepper)
    .update("guidesk/simulated-payments")
    .digest();
  return new SimulatedPaymentAdapter(key, options.pagesUrl.replace(/\/$/, ""), options.store);
}
