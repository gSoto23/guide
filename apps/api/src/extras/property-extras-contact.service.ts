import { Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import type { PropertyExtrasContact, PropertyExtrasContactPutBody } from "@guidesk/contracts";
import { property, propertyExtrasContact, workspaceContact } from "@guidesk/db";
import { normalizePhone } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { Caller } from "../guides/guide-view.service.js";

/**
 * A house's own channel for extras requests (spec 032a Q6, research R6), in the house's
 * «Ajustes» tab. Every member reads it; owners and admins change it (row-level security agrees).
 * Each field set here replaces the workspace's for this house; clearing both removes the row.
 */
@Injectable()
export class PropertyExtrasContactService {
  constructor(private readonly requestDb: RequestDb) {}

  private get tx() {
    return this.requestDb.current();
  }

  async get(workspaceId: string, propertyId: string): Promise<PropertyExtrasContact> {
    await this.assertHouse(workspaceId, propertyId);
    const [house] = await this.tx
      .select()
      .from(propertyExtrasContact)
      .where(eq(propertyExtrasContact.propertyId, propertyId))
      .limit(1);
    const [workspace] = await this.tx
      .select()
      .from(workspaceContact)
      .where(eq(workspaceContact.workspaceId, workspaceId))
      .limit(1);
    return {
      whatsappNumber: house?.whatsappNumber ?? null,
      email: house?.email ?? null,
      workspace: {
        whatsappNumber: workspace?.whatsappEnabled ? workspace.whatsappNumber : null,
        email: workspace?.emailEnabled ? workspace.email : null,
      },
    };
  }

  async put(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: PropertyExtrasContactPutBody,
  ): Promise<PropertyExtrasContact> {
    await this.assertHouse(workspaceId, propertyId);
    const raw = body.whatsappNumber?.trim();
    const whatsappNumber = raw ? normalizePhone(raw) : null;
    if (raw && !whatsappNumber) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { whatsappNumber: ["invalid_phone"] },
      });
    }
    const email = body.email?.toLowerCase() ?? null;
    if (!whatsappNumber && !email) {
      await this.tx
        .delete(propertyExtrasContact)
        .where(eq(propertyExtrasContact.propertyId, propertyId));
    } else {
      const values = { whatsappNumber, email, updatedBy: caller.userId, updatedAt: new Date() };
      await this.tx
        .insert(propertyExtrasContact)
        .values({ propertyId, workspaceId, ...values })
        .onConflictDoUpdate({ target: propertyExtrasContact.propertyId, set: values });
    }
    return this.get(workspaceId, propertyId);
  }

  /** A removed house, or one of another workspace, is not found. */
  private async assertHouse(workspaceId: string, propertyId: string): Promise<void> {
    const [row] = await this.tx
      .select({ id: property.id })
      .from(property)
      .where(
        and(
          eq(property.id, propertyId),
          eq(property.workspaceId, workspaceId),
          eq(property.status, "active"),
        ),
      )
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
  }
}
