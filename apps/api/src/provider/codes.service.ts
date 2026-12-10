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
  checkInDate: string;
  checkoutDate: string;
  extendedUntil: string | null;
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
  check_in_date: string;
  checkout_date: string;
  extended_until: string | null;
  time_zone: string;
  country: string;
  zone_name: string | null;
  balance: number;
}

export interface CodeOutcome {
  result: Exclude<ValidationResult, "unknown" | "booking">;
  /** The last valid day (valid and expired) and the first (not yet valid). */
  lastDay: string;
  firstDay: string;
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
      checkInDate: String(row.check_in_date).slice(0, 10),
      checkoutDate: String(row.checkout_date).slice(0, 10),
      extendedUntil: row.extended_until ? String(row.extended_until).slice(0, 10) : null,
      timeZone: row.time_zone,
      country: row.country,
      zoneName: row.zone_name,
      balance: Number(row.balance),
    };
  }

  /** Valid, expired, not yet valid, revoked, or a house in another country (FR-011). */
  outcome(facts: CodeFacts, businessCountry: string, now: Date): CodeOutcome {
    const validity = benefitCodeValidity(
      {
        checkInDate: facts.checkInDate,
        checkoutDate: facts.checkoutDate,
        extendedUntil: facts.extendedUntil,
        revokedAt: facts.revokedAt,
        timeZone: facts.timeZone,
      },
      now,
    );
    const days = { lastDay: validity.lastDay, firstDay: facts.checkInDate };
    if (validity.state === "revoked") return { result: "revoked", ...days };
    if (facts.country !== businessCountry) return { result: "other_country", ...days };
    if (validity.state === "upcoming") return { result: "not_yet_valid", ...days };
    if (validity.state === "expired") return { result: "expired", ...days };
    return { result: "valid", ...days };
  }
}
