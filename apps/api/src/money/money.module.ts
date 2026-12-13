import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { EarningsController, PayoutDetailsController } from "./earnings.controller.js";
import { EarningsService } from "./earnings.service.js";
import { PayoutDetailsService } from "./payout-details.service.js";

/**
 * The host side of the money flow (spec 031): «Ganancias» and «Datos de pago». Staff screens
 * (collections, payouts) live in the admin module.
 */
@Module({
  imports: [TenancyModule],
  controllers: [EarningsController, PayoutDetailsController],
  providers: [EarningsService, PayoutDetailsService],
  exports: [EarningsService],
})
export class MoneyModule {}
