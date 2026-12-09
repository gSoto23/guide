import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { WorkspaceContactController } from "./workspace-contact.controller.js";
import { WorkspaceContactService } from "./workspace-contact.service.js";

/** «Cómo te llegan los pedidos» (spec 026 US3). */
@Module({
  imports: [TenancyModule],
  controllers: [WorkspaceContactController],
  providers: [WorkspaceContactService],
})
export class WorkspaceContactModule {}
