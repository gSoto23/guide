import { Module } from "@nestjs/common";
import { MoneyModule } from "../money/money.module.js";
import { PhotosModule } from "../photos/photos.module.js";
import { QuestionsModule } from "../questions/questions.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { HomeController } from "./home.controller.js";
import { HomeService } from "./home.service.js";

/** Inicio (spec 032a US1): the host's landing page in one read. */
@Module({
  imports: [TenancyModule, MoneyModule, PhotosModule, QuestionsModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
