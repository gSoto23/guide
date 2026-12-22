import { Module } from "@nestjs/common";
import { PlansModule } from "../plans/plans.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { BillingController } from "./billing.controller.js";
import { CardReturnController } from "./card-return.controller.js";
import { CardsService } from "./cards.service.js";
import { OwnerPlansService } from "./owner-plans.service.js";
import { ReplyPacksService } from "./reply-packs.service.js";
import { SimulatedGatewayController } from "./simulated-gateway.controller.js";

/** The account's card and the owner's plan changes (spec 034b); reply packs (spec 039). */
@Module({
  imports: [TenancyModule, PlansModule],
  controllers: [BillingController, CardReturnController, SimulatedGatewayController],
  providers: [CardsService, OwnerPlansService, ReplyPacksService],
})
export class BillingModule {}
