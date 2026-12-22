import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { DbHandle } from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { Vault } from "@guidesk/vault";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { ConfigModule } from "../config/config.module.js";
import { DatabaseModule, DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { GuideViewService } from "../guides/guide-view.service.js";
import { IntegrationsModule, VAULT } from "../integrations/integrations.module.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { assertSeedAllowed, SeedError, seedStage } from "../seed/seed.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { OBJECT_STORAGE } from "../uploads/storage.provider.js";
import { UploadsModule } from "../uploads/uploads.module.js";

/**
 * The seed command (spec 039 US2, research R4):
 * `pnpm --filter @guidesk/api seed -- --host <address> --business <address>`
 * Fills a test stage with synthetic data for a host and a business email, creating either account
 * when missing, in one transaction, then queues the files' processing; staff's part is the master
 * administrator's. On AWS: `scripts/aws-task.sh <stage> seed …`. It prints the stage, the houses
 * with their plans and scores, and counts: never an email, a code, a link or a secret.
 * Exit 1: wrong arguments; exit 3: refused (production, no master, a busy account, a stage
 * already seeded, or a stage whose payment provider isn't the simulated one).
 */
@Module({
  imports: [ConfigModule, DatabaseModule, IntegrationsModule, UploadsModule],
  providers: [JobQueueService, SecurityLogService, CrossTenantService, GuideViewService],
})
class SeedModule {}

const USAGE = "Usage:\n  seed -- --host <address> --business <address>";
const args = process.argv.slice(2).filter((arg) => arg !== "--");
const option = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};

async function main(): Promise<void> {
  const [hostEmail, businessEmail] = ["host", "business"].map(option);
  if (!hostEmail || !businessEmail || args.length !== 4) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  // FR-011: refused before anything connects.
  try {
    assertSeedAllowed(process.env);
  } catch (error) {
    if (!(error instanceof SeedError)) throw error;
    console.error(error.message);
    process.exitCode = 3;
    return;
  }

  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ["error", "warn"],
  });
  try {
    const config = app.get<ApiConfig>(API_CONFIG);
    const requestDb = app.get(RequestDb);
    const views = app.get(GuideViewService);
    const result = await seedStage(
      {
        db: app.get<DbHandle>(DB_HANDLE).db,
        vault: app.get<Vault>(VAULT),
        storage: app.get<ObjectStoragePort>(OBJECT_STORAGE),
        jobs: app.get(JobQueueService),
        score: (tx, workspaceId, propertyId) =>
          requestDb.run(tx, () => views.liveCompleteness(workspaceId, propertyId)),
        paymentsMode: config.integrations.payments.mode,
      },
      { hostEmail, businessEmail, guideUrl: config.GUIDE_URL },
    );
    const { counts } = result;
    console.warn(
      [
        `Seeded ${config.STAGE ?? "local"}: «${result.workspaceName}».`,
        ...(["host", "business"] as const)
          .filter((role) => result.created[role])
          .map((role) => `  Created the ${role} account, verified, with no password.`),
        ...result.properties.map(
          (house) => `  ${house.name}: ${house.plan}, guide score ${house.score}`,
        ),
        `  ${counts.stays} stays, ${counts.businesses} businesses, ${counts.bookings} bookings,`,
        `  ${counts.purchases} purchases (${counts.purchasesWithoutPhoto} without a photo).`,
        // Spec 039: its stay link is never printed; copy it from the portal's Calendario.
        `Public example: «${result.example.workspaceName}», ${result.example.property.name}: ` +
          `${result.example.property.plan}, guide score ${result.example.property.score}.`,
      ].join("\n"),
    );
  } catch (error) {
    if (!(error instanceof SeedError)) throw error;
    console.error(`${error.message}\n${USAGE}`);
    process.exitCode = 3;
  } finally {
    await app.close();
  }
}

await main();
