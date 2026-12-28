import { Inject, Injectable } from "@nestjs/common";
import type { MissingPurchaseInput } from "@guidesk/contracts";
import { eq } from "drizzle-orm";
import { benefitCode, missingPurchaseReport, type DbHandle } from "@guidesk/db";
import {
  benefitCodeValidity,
  MISSING_REPORTS_PER_CODE,
  MISSING_REPORTS_PER_DAY,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";
import { BenefitsReadService, type BenefitsPlace } from "./benefits-read.service.js";

/**
 * «¿Falta una compra?» (spec 028 US5, FR-023 to FR-025): a stay-link guest reports a purchase that
 * was not registered. Staff review reports in spec 033. Five per code a day, twenty in all.
 */
@Injectable()
export class MissingReportsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly reads: BenefitsReadService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async create(
    place: BenefitsPlace,
    stayRow: { id: string; checkInDate: string; checkoutDate: string },
    body: MissingPurchaseInput,
    now = new Date(),
  ): Promise<{ id: string }> {
    const code = await this.reads.latestCodeOf(stayRow.id);
    if (!code || code.revokedAt) throw new ApiProblem(409, "code_not_valid");
    const validity = benefitCodeValidity(
      { checkoutDate: stayRow.checkoutDate, revokedAt: null, timeZone: place.timeZone },
      now,
    );
    if (validity.state !== "active") throw new ApiProblem(409, "code_not_valid");

    const fields: Record<string, string[]> = {};
    if (!(await this.reads.isReportable(place, body.businessId))) {
      fields.businessId = ["business_not_in_network"];
    }
    const dayOf = (instant: Date) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: place.timeZone }).format(instant);
    const today = dayOf(now);
    // The code works from the day it was made (FR-003 as amended 2026-12-27), before arrival too.
    if (body.purchaseDate > today) fields.purchaseDate = ["date_in_future"];
    else if (body.purchaseDate < dayOf(code.createdAt) || body.purchaseDate > validity.lastDay) {
      fields.purchaseDate = ["date_outside_code"];
    }
    if (Object.keys(fields).length > 0) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
    }

    // A code at twenty is refused before it spends one of the day's five.
    if ((await this.reads.reportCount(code.id)) >= MISSING_REPORTS_PER_CODE) {
      throw new ApiProblem(429, "report_limit");
    }
    // The daily limit runs on its own connection before the transaction, never while the code's
    // row is locked: a burst would otherwise hold the lock waiting for a pooled connection.
    const limit = await this.rateLimit.consume(
      `missing-report:code:${code.id}`,
      MISSING_REPORTS_PER_DAY,
      24 * 60 * 60,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    // The code row is locked while counting again and inserting, so parallel reports are checked
    // one after the other and never pass twenty (AC-SEC-005), as the points ledger does.
    return this.handle.db.transaction(async (tx) => {
      await tx
        .select({ id: benefitCode.id })
        .from(benefitCode)
        .where(eq(benefitCode.id, code.id))
        .for("update");
      if ((await this.reads.reportCount(code.id, tx)) >= MISSING_REPORTS_PER_CODE) {
        throw new ApiProblem(429, "report_limit");
      }
      const [row] = await tx
        .insert(missingPurchaseReport)
        .values({
          workspaceId: place.workspaceId,
          benefitCodeId: code.id,
          businessId: body.businessId,
          purchaseDate: body.purchaseDate,
          approxAmountCrc: body.approxAmountCrc,
          note: body.note ? body.note : null,
        })
        .returning({ id: missingPurchaseReport.id });
      return { id: row!.id };
    });
  }
}
