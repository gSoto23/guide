import { Module } from "@nestjs/common";
import { LockedFieldsModule } from "../locked-fields/locked-fields.module.js";
import { PropertiesModule } from "../properties/properties.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { HouseController } from "./house.controller.js";
import { HouseService } from "./house.service.js";

/** «Editar datos de la casa» (spec 026 US2). */
@Module({
  imports: [TenancyModule, PropertiesModule, LockedFieldsModule],
  controllers: [HouseController],
  providers: [HouseService],
})
export class HouseModule {}
