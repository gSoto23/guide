import { Module } from "@nestjs/common";
import { FetchLinkResolver, LinkResolver } from "./link-resolver.js";
import { MapsController } from "./maps.controller.js";

/** «Pegar enlace» for the pin picker (spec 026 US2). */
@Module({
  controllers: [MapsController],
  providers: [{ provide: LinkResolver, useClass: FetchLinkResolver }],
})
export class MapsModule {}
