import { Injectable } from "@nestjs/common";
import { and, eq, inArray } from "drizzle-orm";
import type {
  HouseCodeBody,
  HouseCodeSaved,
  HouseCodeSlot,
  HouseData,
  HouseDataPutBody,
  HouseDataSaved,
  HouseSavedCodeBody,
  Pin,
} from "@guidesk/contracts";
import { property, restrictedValuePublic, stay } from "@guidesk/db";
import {
  accessMethodAfter,
  can,
  HOUSE_CODE_SLOTS,
  missingCodes,
  normalizePhone,
  textHasCode,
} from "@guidesk/domain";
import { printHouseAddress } from "@guidesk/domain/cr-divisions";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { Caller } from "../guides/guide-view.service.js";
import { LockedFieldsService } from "../locked-fields/locked-fields.service.js";
import { RevealService } from "../locked-fields/reveal.service.js";
import { PropertiesService } from "../properties/properties.service.js";

type PropertyRow = typeof property.$inferSelect;
type CodeKind = "gate_code" | "lockbox_code" | "wifi_password";

/** The property column that holds each slot's field (spec 044 FR-B05). */
const SLOT_COLUMN = {
  gate_code: "gateCodeFieldId",
  lockbox_code: "lockboxCodeFieldId",
  wifi_password: "wifiPasswordFieldId",
} as const satisfies Record<HouseCodeSlot, keyof PropertyRow>;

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
    return this.view(caller, await this.properties.loadActive(caller, workspaceId, propertyId));
  }

  async put(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: HouseDataPutBody,
  ): Promise<HouseDataSaved> {
    const current = await this.properties.loadActive(caller, workspaceId, propertyId);
    const support = caller.role === "support";
    // Spec 046 FR-C15: support replaces a code or the note and never clears one it cannot see.
    if (
      support &&
      (body.gateCode === null ||
        body.lockboxCode === null ||
        body.wifi.password?.value === null ||
        body.checkInNote === null)
    ) {
      throw new ApiProblem(422, "support_value_required", "Type a new value to replace it.");
    }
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
      await this.fields.setVisibility(
        caller,
        workspaceId,
        propertyId,
        wifi,
        password.public,
        password.value ?? undefined,
      );
    }
    const center = body.healthCenter;
    const [row] = await this.tx
      .update(property)
      .set({
        accessMethod: body.accessMethod,
        // Omitted keeps the note (support writes it without reading it, FR-C15).
        ...(body.checkInNote !== undefined ? { checkInNote: body.checkInNote } : {}),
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
    // Support compares the note with the codes it sent only, never with stored ones, so the
    // warning cannot be used to guess a code (FR-C15, B3).
    const sent = written.filter((value): value is string => typeof value === "string");
    const codes = !note
      ? []
      : support
        ? sent
        : [...(await this.reveals.valuesOf(workspaceId, propertyId, replaced)), ...sent];
    return {
      ...(await this.view(caller, row!)),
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

  /**
   * Spec 044 FR-B05 to FR-B07: the interview writes one designated code (or the Wi-Fi network with
   * its password). The house row is locked first; the slot's field is updated when there is one and
   * created otherwise, through feature 003's service (encryption, security log). The access method
   * follows on the server; a Wi-Fi password keeps its visibility, and a new one is private. The
   * value goes nowhere else and never comes back.
   */
  async saveCode(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: HouseCodeBody,
  ): Promise<HouseCodeSaved> {
    const row = await this.lockForCode(caller, workspaceId, propertyId);
    const column = SLOT_COLUMN[body.slot];
    let fieldId = row[column];
    if (body.value !== undefined) {
      // The database keeps a slot to fields of its own kind (the property_card_codes_match trigger).
      if (fieldId) {
        await this.fields.update(caller, workspaceId, propertyId, fieldId, { value: body.value });
      } else {
        fieldId = (
          await this.fields.create(caller, workspaceId, propertyId, {
            kind: body.slot,
            value: body.value,
          })
        ).id;
      }
    } else if (!fieldId) {
      // The network alone needs a saved password; the question asks for one otherwise.
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { value: ["required"] },
      });
    }
    const accessMethod = await this.designate(caller, row, body.slot, fieldId, {
      ...(body.slot === "wifi_password" ? { wifiNetwork: body.network } : {}),
    });
    const note = row.checkInNote;
    return {
      slot: body.slot,
      accessMethod,
      warnings: {
        noteHasCode: note && body.value !== undefined ? textHasCode(note, [body.value]) : false,
      },
    };
  }

  /**
   * «Usarlo en la llegada» (spec 044 FR-B07): an empty slot takes the one protected field of its
   * kind the house has outside the slots. The server picks it: no field id from the client, and
   * nothing when there are none or several.
   */
  async useSavedCode(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: HouseSavedCodeBody,
  ): Promise<HouseCodeSaved> {
    const row = await this.lockForCode(caller, workspaceId, propertyId);
    if (row[SLOT_COLUMN[body.slot]])
      throw new ApiProblem(409, "conflict", "The slot already holds a code.");
    const candidates = (await this.savedCodes(row, [body.slot])).get(body.slot) ?? [];
    if (candidates.length !== 1)
      throw new ApiProblem(409, "conflict", "There is no single saved code for this slot.");
    const accessMethod = await this.designate(caller, row, body.slot, candidates[0]!, {});
    const codes = row.checkInNote
      ? await this.reveals.valuesOf(workspaceId, propertyId, [candidates[0]!])
      : [];
    return {
      slot: body.slot,
      accessMethod,
      warnings: { noteHasCode: row.checkInNote ? textHasCode(row.checkInNote, codes) : false },
    };
  }

  /**
   * Owners and admins only, both for writing a property and for codes (the auditor's B3
   * condition 1): anyone else gets the same 404 as an unknown house. The row is locked so two
   * writes to one slot never make two fields.
   */
  private async lockForCode(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
  ): Promise<PropertyRow> {
    if (!can(caller.role, "properties.manage")) throw new ApiProblem(404, "not_found");
    await this.properties.loadActive(caller, workspaceId, propertyId);
    const [row] = await this.tx
      .select()
      .from(property)
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .for("update");
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }

  /**
   * Protected fields of the slots' kinds that no slot holds, by slot, in one read: the request's
   * transaction is one client, so its queries go one at a time (spec 045 FR-E03).
   */
  private async savedCodes(
    row: PropertyRow,
    slots: readonly HouseCodeSlot[],
  ): Promise<Map<HouseCodeSlot, string[]>> {
    const saved = new Map<HouseCodeSlot, string[]>();
    if (slots.length === 0) return saved;
    const held = HOUSE_CODE_SLOTS.map((each) => row[SLOT_COLUMN[each]]).filter(
      (id): id is string => id !== null,
    );
    const rows = await this.tx
      .select({
        id: restrictedValuePublic.id,
        kind: restrictedValuePublic.kind,
        isSet: restrictedValuePublic.isSet,
      })
      .from(restrictedValuePublic)
      .where(
        and(
          eq(restrictedValuePublic.propertyId, row.id),
          eq(restrictedValuePublic.workspaceId, row.workspaceId),
          inArray(restrictedValuePublic.kind, [...slots]),
        ),
      );
    for (const each of rows) {
      if (!each.isSet || held.includes(each.id)) continue;
      const slot = each.kind as HouseCodeSlot;
      saved.set(slot, [...(saved.get(slot) ?? []), each.id]);
    }
    return saved;
  }

  /**
   * Puts the field in its slot, with the access method that follows, and refreshes the score. A
   * field newly in a slot is logged: guests with a stay link can reach it from now on.
   */
  private async designate(
    caller: Caller,
    row: PropertyRow,
    slot: HouseCodeSlot,
    fieldId: string,
    extra: { wifiNetwork?: string },
  ) {
    if (row[SLOT_COLUMN[slot]] !== fieldId) {
      await this.fields.designated(caller, row.workspaceId, row.id, { id: fieldId, kind: slot });
    }
    const accessMethod = accessMethodAfter(row.accessMethod, slot);
    await this.tx
      .update(property)
      .set({ [SLOT_COLUMN[slot]]: fieldId, accessMethod, ...extra })
      .where(and(eq(property.id, row.id), eq(property.workspaceId, row.workspaceId)));
    await this.properties.refreshGuideScore(row.workspaceId, row.id);
    return accessMethod;
  }

  private async view(caller: Caller, row: PropertyRow): Promise<HouseData> {
    const support = caller.role === "support";
    const emptySlots = HOUSE_CODE_SLOTS.filter((slot) => !row[SLOT_COLUMN[slot]]);
    const saved = await this.savedCodes(row, emptySlots);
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
    // Spec 039 (the auditor's condition 4): anyone can reveal this house's locked values. Support
    // reads no stays (spec 046 FR-C14).
    const [example] = support
      ? []
      : await this.tx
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
      // Support sees whether there is a note, never its text (spec 046 FR-C15, B3).
      checkInNote: support ? null : row.checkInNote,
      checkInNoteSet: row.checkInNote !== null && row.checkInNote !== "",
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
      savedCodes: emptySlots.flatMap((slot) => {
        const count = saved.get(slot)?.length ?? 0;
        return count > 0 ? [{ slot, count }] : [];
      }),
      version: row.updatedAt.toISOString(),
    };
  }
}
