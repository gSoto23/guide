import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { AccountModule } from "./account/account.module.js";
import { AdminModule } from "./admin/admin.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { CalendarFeedsModule } from "./calendar-feeds/calendar-feeds.module.js";
import { SessionGuard } from "./auth/session.guard.js";
import { IdempotencyInterceptor } from "./common/idempotency.interceptor.js";
import { ProblemFilter } from "./common/problem.filter.js";
import { RlsInterceptor } from "./common/rls.interceptor.js";
import { ConfigModule } from "./config/config.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { EmailModule } from "./email/email.module.js";
import { ExtractionsModule } from "./extractions/extractions.module.js";
import { GuideMediaModule } from "./guide-media/guide-media.module.js";
import { GuidesModule } from "./guides/guides.module.js";
import { GuideDocumentsModule } from "./guide-documents/guide-documents.module.js";
import { InterviewsModule } from "./interviews/interviews.module.js";
import { SharedBlocksModule } from "./shared-blocks/shared-blocks.module.js";
import { ChatModule } from "./chat/chat.module.js";
import { AssistantModule } from "./assistant/assistant.module.js";
import { CalendarModule } from "./calendar/calendar.module.js";
import { ExtrasModule } from "./extras/extras.module.js";
import { AnalyticsModule } from "./analytics/analytics.module.js";
import { PlansModule } from "./plans/plans.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { PushModule } from "./push/push.module.js";
import { GuestModule } from "./guest/guest.module.js";
import { ShareModule } from "./share/share.module.js";
import { HouseModule } from "./house/house.module.js";
import { MapsModule } from "./maps/maps.module.js";
import { MoneyModule } from "./money/money.module.js";
import { WorkspaceContactModule } from "./workspace-contact/workspace-contact.module.js";
import { LockedFieldsModule } from "./locked-fields/locked-fields.module.js";
import { ImportRunsModule } from "./imports/import-runs.module.js";
import { HealthController } from "./health/health.controller.js";
import { IntegrationsModule } from "./integrations/integrations.module.js";
import { ListingContentModule } from "./listing-content/listing-content.module.js";
import { PropertiesModule } from "./properties/properties.module.js";
import { QuestionsModule } from "./questions/questions.module.js";
import { HomeModule } from "./home/home.module.js";
import { BookingsModule } from "./bookings/bookings.module.js";
import { ProviderModule } from "./provider/provider.module.js";
import { UploadsModule } from "./uploads/uploads.module.js";
import { SecurityModule } from "./security/security.module.js";
import { StaysModule } from "./stays/stays.module.js";
import { TenancyModule } from "./tenancy/tenancy.module.js";

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    EmailModule,
    SecurityModule,
    AuthModule,
    AccountModule,
    TenancyModule,
    IntegrationsModule,
    UploadsModule,
    PropertiesModule,
    GuidesModule,
    GuideMediaModule,
    LockedFieldsModule,
    HouseModule,
    MapsModule,
    MoneyModule,
    WorkspaceContactModule,
    InterviewsModule,
    GuideDocumentsModule,
    SharedBlocksModule,
    GuestModule,
    ChatModule,
    AssistantModule,
    ExtrasModule,
    CalendarModule,
    AnalyticsModule,
    QuestionsModule,
    HomeModule,
    PlansModule,
    BillingModule,
    PushModule,
    ShareModule,
    ListingContentModule,
    CalendarFeedsModule,
    StaysModule,
    ExtractionsModule,
    ImportRunsModule,
    AdminModule,
    ProviderModule,
    BookingsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: SessionGuard },
    // Order matters: idempotency wraps the RLS transaction, so it stores only committed results.
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_INTERCEPTOR, useClass: RlsInterceptor },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
