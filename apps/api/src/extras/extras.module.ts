import { Module } from "@nestjs/common";
import { PhotosModule } from "../photos/photos.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { PropertyExtrasController, ServiceRequestsController } from "./extras.controller.js";
import { ExtrasService } from "./extras.service.js";
import { PropertyExtrasContactController } from "./property-extras-contact.controller.js";
import { PropertyExtrasContactService } from "./property-extras-contact.service.js";
import { ServiceRequestsService } from "./service-requests.service.js";

/** The catalog and add-on requests for members (feature 008); guest routes are in the guest module. */
@Module({
  imports: [TenancyModule, PhotosModule],
  controllers: [
    PropertyExtrasController,
    ServiceRequestsController,
    PropertyExtrasContactController,
  ],
  providers: [ExtrasService, ServiceRequestsService, PropertyExtrasContactService],
  // Feature 018: the stay view lists a stay's requests the same way.
  exports: [ServiceRequestsService],
})
export class ExtrasModule {}
