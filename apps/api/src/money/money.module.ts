import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { EarningsController } from "./earnings.controller.js";
import { EarningsService } from "./earnings.service.js";

/**
 * The host side of the money flow (spec 031): «Ganancias». Staff screens (collections, payouts)
 * live in the admin module.
 */
@Module({
  imports: [TenancyModule],
  controllers: [EarningsController],
  providers: [EarningsService],
})
export class MoneyModule {}
