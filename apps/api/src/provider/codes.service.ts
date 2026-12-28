import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { benefitCodeValidity, type ValidationResult } from "@guidesk/domain";
import { RequestDb } from "../database/request-db.js";

/** What a validation may know about a code (research R3); nothing about the guest or the house. */
export interface CodeFacts {
  benefitCodeId: string;
  workspaceId: string;
  code: string;
  revokedAt: Date | null;
  checkoutDate: string;
  timeZone: string;
  country: string;
  zoneName: string | null;
  balance: number;
}

interface LookupRow extends Record<string, unknown> {
  benefit_code_id: string;
  workspace_id: string;
  code: string;
  revoked_at: string | Date | null;
  checkout_date: string;
  time_zone: string;
  country: string;
  zone_name: string | null;
  balance: number;
}

export interface CodeOutcome {
  /**
   * `not_yet_valid` stays readable on recorded validations, but no new one gets it: a code works
   * from its creation (FR-003 as amended 2026-12-27).
   */
  result: Exclude<ValidationResult, "unknown" | "booking" | "not_yet_valid">;
  /** The last valid day: 30 days after checkout. */
  lastDay: string;
}

/**
 * The validation's one read across tenants (SEC-28, research R3): `provider_code_lookup` returns
 * only the fields above, and only to a caller with a business role.
 */
@Injectable()
export class ProviderCodesService {
  constructor(private readonly requestDb: RequestDb) {}

  async lookup(code: string): Promise<CodeFacts | null> {
    const { rows } = await this.requestDb
      .current()
      .execute<LookupRow>(sql`SELECT * FROM provider_code_lookup(${code})`);
    const row = rows[0];
    if (!row) return null;
    return {
      benefitCodeId: row.benefit_code_id,
      workspaceId: row.workspace_id,
      code: row.code,
      revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
      checkoutDate: String(row.checkout_date).slice(0, 10),
      timeZone: row.time_zone,
      country: row.country,
      zoneName: row.zone_name,
      balance: Number(row.balance),
    };
  }

  /** Valid (before arrival too), expired, revoked, or a house in another country (FR-011). */
  outcome(facts: CodeFacts, businessCountry: string, now: Date): CodeOutcome {
    const validity = benefitCodeValidity(
      { checkoutDate: facts.checkoutDate, revokedAt: facts.revokedAt, timeZone: facts.timeZone },
      now,
    );
    const { lastDay } = validity;
    if (validity.state === "revoked") return { result: "revoked", lastDay };
    if (facts.country !== businessCountry) return { result: "other_country", lastDay };
    if (validity.state === "expired") return { result: "expired", lastDay };
    return { result: "valid", lastDay };
  }
}
