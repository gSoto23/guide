import { Injectable } from "@nestjs/common";
import { and, eq, inArray } from "drizzle-orm";
import type { HouseData, HouseDataPutBody, HouseDataSaved, Pin } from "@guidesk/contracts";
import { property, restrictedValuePublic, stay } from "@guidesk/db";
import { missingCodes, normalizePhone, textHasCode } from "@guidesk/domain";
import { printHouseAddress } from "@guidesk/domain/cr-divisions";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { Caller } from "../guides/guide-view.service.js";
import { LockedFieldsService } from "../locked-fields/locked-fields.service.js";
import { RevealService } from "../locked-fields/reveal.service.js";
import { PropertiesService } from "../properties/properties.service.js";

type PropertyRow = typeof property.$inferSelect;
type CodeKind = "gate_code" | "lockbox_code" | "wifi_password";

function hhmm(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

function pinOf(latitude: number | null, longitude: number | null): Pin | null {
  return latitude !== null && longitude !== null ? { latitude, longitude } : null;
}

/** True when the body writes a gate or lockbox code or the Wi-Fi key; step-up and MFA apply (contracts/api.md). */
export function touchesCodes(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const value = body as {
    gateCode?: unknown;
    lockboxCode?: unknown;
    wifi?: { password?: unknown };
  };
  return (
    value.gateCode !== undefined ||
    value.lockboxCode !== undefined ||
    (typeof value.wifi === "object" && value.wifi !== null && value.wifi.password !== undefined)
  );
}

/**
 * «Editar datos de la casa» (spec 026 US2, FR-016 to FR-020): times, Wi-Fi, the access method and
 * its codes, the check-in note, the address, the pin and the health center, saved at once. Codes
 * are locked fields written through feature 003's service, and the property points to them; no
 * response carries a code value.
 */
@Injectable()
export class HouseService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly properties: PropertiesService,
    private readonly fields: LockedFieldsService,
    private readonly reveals: RevealService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async get(caller: Caller, workspaceId: string, propertyId: string): Promise<HouseData> {
    return this.view(await this.properties.loadActive(caller, workspaceId, propertyId));
  }

  async put(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: HouseDataPutBody,
  ): Promise<HouseDataSaved> {
    const current = await this.properties.loadActive(caller, workspaceId, propertyId);
    // Audit S2: lock the row before comparing, so of two saves with the same version one waits,
    // then sees the new version and gets the conflict.
    const [locked] = await this.tx
      .select({ updatedAt: property.updatedAt })
      .from(property)
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .for("update");
    if (!locked || locked.updatedAt.toISOString() !== body.version) {
      throw new ApiProblem(409, "version_conflict");
    }
    const { address } = body;
    const healthPhone = body.healthCenter?.phone ? normalizePhone(body.healthCenter.phone) : null;
    if (body.healthCenter?.phone && !healthPhone) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { "healthCenter.phone": ["invalid_phone"] },
      });
    }
    // Core facts keep feature 002's rules (setup status, missing facts, edited facts for CSV).
    await this.properties.update(caller, workspaceId, propertyId, {
      checkInTime: body.checkInTime,
      checkoutTime: body.checkoutTime,
      country: address.country,
      addressLine1: address.line1,
      addressUnit: address.unit,
      city: address.city,
      region: address.region,
      postalCode: address.postalCode,
      districtCode: address.districtCode,
    });
    const gate = await this.writeCode(
      caller,
      current,
      "gate_code",
      current.gateCodeFieldId,
      body.gateCode,
    );
    const lockbox = await this.writeCode(
      caller,
      current,
      "lockbox_code",
      current.lockboxCodeFieldId,
      body.lockboxCode,
    );
    const password = body.wifi.password;
    const wifi = await this.writeCode(
      caller,
      current,
      "wifi_password",
      current.wifiPasswordFieldId,
      password?.value,
    );
    if (wifi && password) {
      await this.fields.setVisibility(caller, workspaceId, propertyId, wifi, password.public);
    }
    const center = body.healthCenter;
    const [row] = await this.tx
      .update(property)
      .set({
        accessMethod: body.accessMethod,
        checkInNote: body.checkInNote ?? null,
        wifiNetwork: body.wifi.network ?? null,
        latitude: body.pin.latitude,
        longitude: body.pin.longitude,
        gateCodeFieldId: gate,
        lockboxCodeFieldId: lockbox,
        wifiPasswordFieldId: wifi,
        healthCenterName: center?.name ?? null,
        healthCenterPhone: healthPhone,
        healthCenterHours: center?.hours ?? null,
        healthCenterLatitude: center?.pin?.latitude ?? null,
        healthCenterLongitude: center?.pin?.longitude ?? null,
      })
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .returning();
    const note = row!.checkInNote;
    // The codes written in this request are not committed yet: they come from the body, and the
    // stored values they replace are left out.
    const written = [body.gateCode, body.lockboxCode, password?.value];
    const replaced = [
      current.gateCodeFieldId,
      current.lockboxCodeFieldId,
      current.wifiPasswordFieldId,
    ].filter((id, index): id is string => id !== null && written[index] !== undefined);
    const codes = note
      ? [
          ...(await this.reveals.valuesOf(workspaceId, propertyId, replaced)),
          ...written.filter((value): value is string => typeof value === "string"),
        ]
      : [];
    return {
      ...(await this.view(row!)),
      warnings: { noteHasCode: note ? textHasCode(note, codes) : false },
    };
  }

  /**
   * Writes one designated code and returns the field id the property keeps: omitted keeps it,
   * null deletes it, a value changes it or creates the locked field.
   */
  private async writeCode(
    caller: Caller,
    row: PropertyRow,
    kind: CodeKind,
    fieldId: string | null,
    value: string | null | undefined,
  ): Promise<string | null> {
    if (value === undefined) return fieldId;
    if (value === null) {
      if (fieldId) await this.fields.remove(caller, row.workspaceId, row.id, fieldId, true);
      return null;
    }
    if (fieldId) {
      await this.fields.update(caller, row.workspaceId, row.id, fieldId, { value });
      return fieldId;
    }
    const created = await this.fields.create(caller, row.workspaceId, row.id, {
      kind,
      value,
      sectionKind: "arrival",
    });
    return created.id;
  }

  private async view(row: PropertyRow): Promise<HouseData> {
    const ids = [row.gateCodeFieldId, row.lockboxCodeFieldId, row.wifiPasswordFieldId].filter(
      (id): id is string => Boolean(id),
    );
    const fields = ids.length
      ? await this.tx
          .select({
            id: restrictedValuePublic.id,
            isSet: restrictedValuePublic.isSet,
            isPublic: restrictedValuePublic.isPublic,
          })
          .from(restrictedValuePublic)
          .where(
            and(
              eq(restrictedValuePublic.propertyId, row.id),
              inArray(restrictedValuePublic.id, ids),
            ),
          )
      : [];
    const state = (id: string | null) => {
      const field = fields.find((candidate) => candidate.id === id);
      return field ? { fieldId: field.id, set: field.isSet } : null;
    };
    const gate = state(row.gateCodeFieldId);
    const lockbox = state(row.lockboxCodeFieldId);
    const wifi = state(row.wifiPasswordFieldId);
    const printed = printHouseAddress(row);
    // Spec 039 (the auditor's condition 4): anyone can reveal this house's locked values.
    const [example] = await this.tx
      .select({ id: stay.id })
      .from(stay)
      .where(
        and(
          eq(stay.workspaceId, row.workspaceId),
          eq(stay.propertyId, row.id),
          eq(stay.publicExample, true),
        ),
      )
      .limit(1);
    return {
      checkInTime: hhmm(row.checkInTime),
      checkoutTime: hhmm(row.checkoutTime),
      timeZone: row.timeZone,
      wifi: {
        network: row.wifiNetwork,
        password: wifi
          ? {
              ...wifi,
              public: fields.some((field) => field.id === wifi.fieldId && field.isPublic),
            }
          : null,
      },
      accessMethod: row.accessMethod,
      codes: { gate, lockbox },
      missingCodes: missingCodes(row.accessMethod, {
        gate: Boolean(gate?.set),
        lockbox: Boolean(lockbox?.set),
      }),
      checkInNote: row.checkInNote,
      address: {
        country: row.country,
        districtCode: row.districtCode,
        line1: row.addressLine1,
        unit: row.addressUnit,
        city: row.city,
        region: row.region,
        postalCode: row.postalCode,
        printed: printed?.printed ?? null,
        copyLine: printed?.copyLine ?? null,
      },
      pin: pinOf(row.latitude, row.longitude),
      healthCenter: row.healthCenterName
        ? {
            name: row.healthCenterName,
            phone: row.healthCenterPhone,
            hours: row.healthCenterHours,
            pin: pinOf(row.healthCenterLatitude, row.healthCenterLongitude),
          }
        : null,
      publicExample: example !== undefined,
      version: row.updatedAt.toISOString(),
    };
  }
}
