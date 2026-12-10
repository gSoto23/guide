import { Module } from "@nestjs/common";
import { ProviderAccessGuard } from "./access.guard.js";

/** The provider panel's API (spec 029): business accesses, under /v1/provider. */
@Module({
  controllers: [],
  providers: [ProviderAccessGuard],
})
export class ProviderModule {}
