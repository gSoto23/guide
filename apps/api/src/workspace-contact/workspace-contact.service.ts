import { Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import type { WorkspaceContact, WorkspaceContactPutBody } from "@guidesk/contracts";
import { workspaceContact } from "@guidesk/db";
import { normalizePhone } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { Caller } from "../guides/guide-view.service.js";

const DEFAULTS: WorkspaceContact = {
  whatsappNumber: null,
  whatsappEnabled: false,
  email: null,
  emailEnabled: false,
  urgentPhone: null,
  version: 0,
};

/**
 * «Cómo te llegan los pedidos» (spec 026 US3, FR-024): the workspace's WhatsApp number and email
 * for extras requests, each switched on or off, and the urgent phone. Phones are stored as digits.
 * Saves are optimistic on `version`; a workspace without a row reads the defaults at version 0.
 */
@Injectable()
export class WorkspaceContactService {
  constructor(private readonly requestDb: RequestDb) {}

  private get tx() {
    return this.requestDb.current();
  }

  async get(workspaceId: string): Promise<WorkspaceContact> {
    const [row] = await this.tx
      .select()
      .from(workspaceContact)
      .where(eq(workspaceContact.workspaceId, workspaceId))
      .limit(1);
    return row ? view(row) : DEFAULTS;
  }

  async put(
    caller: Caller,
    workspaceId: string,
    body: WorkspaceContactPutBody,
  ): Promise<WorkspaceContact> {
    const fields: Record<string, string[]> = {};
    const phone = (key: "whatsappNumber" | "urgentPhone") => {
      const value = body[key]?.trim();
      if (!value) return null;
      const digits = normalizePhone(value);
      if (!digits) fields[key] = ["invalid_phone"];
      return digits;
    };
    const whatsappNumber = phone("whatsappNumber");
    const urgentPhone = phone("urgentPhone");
    if (body.whatsappEnabled && !body.whatsappNumber?.trim()) {
      fields.whatsappNumber = ["channel_without_value"];
    }
    if (body.emailEnabled && !body.email) fields.email = ["channel_without_value"];
    if (Object.keys(fields).length > 0) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
    }
    const values = {
      whatsappNumber,
      whatsappEnabled: body.whatsappEnabled,
      email: body.email?.toLowerCase() ?? null,
      emailEnabled: body.emailEnabled,
      urgentPhone,
      updatedBy: caller.userId,
      updatedAt: new Date(),
    };
    if (body.version === 0) {
      const [row] = await this.tx
        .insert(workspaceContact)
        .values({ workspaceId, ...values, version: 1 })
        .onConflictDoNothing({ target: workspaceContact.workspaceId })
        .returning();
      if (!row) throw new ApiProblem(409, "version_conflict");
      return view(row);
    }
    const [row] = await this.tx
      .update(workspaceContact)
      .set({ ...values, version: body.version + 1 })
      .where(
        and(
          eq(workspaceContact.workspaceId, workspaceId),
          eq(workspaceContact.version, body.version),
        ),
      )
      .returning();
    if (!row) throw new ApiProblem(409, "version_conflict");
    return view(row);
  }
}

function view(row: typeof workspaceContact.$inferSelect): WorkspaceContact {
  return {
    whatsappNumber: row.whatsappNumber,
    whatsappEnabled: row.whatsappEnabled,
    email: row.email,
    emailEnabled: row.emailEnabled,
    urgentPhone: row.urgentPhone,
    version: row.version,
  };
}
