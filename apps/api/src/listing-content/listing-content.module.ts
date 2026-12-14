import { Module } from "@nestjs/common";
import { GuidesModule } from "../guides/guides.module.js";
import { PropertiesModule } from "../properties/properties.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { ListingContentController } from "./listing-content.controller.js";
import { ListingContentService } from "./listing-content.service.js";

/** Listing content review (T028). */
@Module({
  imports: [PropertiesModule, GuidesModule, TenancyModule],
  controllers: [ListingContentController],
  providers: [ListingContentService],
  exports: [ListingContentService],
})
export class ListingContentModule {}
