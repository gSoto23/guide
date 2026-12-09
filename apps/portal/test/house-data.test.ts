import { describe, expect, it } from "vitest";
import type { HouseData } from "@guidesk/contracts";
import { CR_PROVINCES } from "@guidesk/domain/cr-divisions";
import {
  cantonsOf,
  districtsOf,
  errorSummary,
  fieldId,
  formFromHouse,
  houseBody,
  noteLeft,
  postalAfterDistrict,
  previewLine,
  selectionOf,
} from "../lib/house-data";

/** «Editar datos de la casa» form helpers (spec 026 US2, T040). Fictional data only. */
const SAVED: HouseData = {
  checkInTime: "15:00",
  checkoutTime: "11:00",
  timeZone: "America/Costa_Rica",
  wifi: { network: "CasaDemo", password: { fieldId: "w1", set: true, public: false } },
  accessMethod: "keybox",
  codes: { gate: null, lockbox: { fieldId: "l1", set: true } },
  missingCodes: [],
  checkInNote: null,
  address: {
    country: "CR",
    districtCode: "10105",
    line1: "Calle Ficticia 123",
    unit: null,
    city: "San José",
    region: "San José",
    postalCode: "10105",
    printed: "Calle Ficticia 123\nZapote, San José, San José, 10105",
    copyLine: "Calle Ficticia 123; Zapote, San José, San José, 10105",
  },
  pin: null,
  healthCenter: null,
  version: "2026-12-08T10:00:00.000Z",
};

describe("linked lists (FR-020)", () => {
  it("lists the cantones of a provincia and the distritos of a cantón", () => {
    expect(cantonsOf(CR_PROVINCES, "1")[0]).toMatchObject({ code: "101", name: "San José" });
    expect(districtsOf(CR_PROVINCES, "101").map((d) => d.name)).toContain("Zapote");
    expect(cantonsOf(CR_PROVINCES, "9")).toEqual([]);
    expect(districtsOf(CR_PROVINCES, "199")).toEqual([]);
    expect(selectionOf("50205")).toEqual({ province: "5", canton: "502" });
  });
});

describe("postal code from the distrito", () => {
  it("fills an empty or untouched postal code, and keeps one the host typed", () => {
    expect(postalAfterDistrict("", "10105", "")).toBe("10105");
    expect(postalAfterDistrict("10105", "50205", "10105")).toBe("50205");
    expect(postalAfterDistrict("10105", "50205", "10199")).toBe("10199");
  });
});

describe("preview line", () => {
  it("prints the address as the guide does", () => {
    expect(
      previewLine(CR_PROVINCES, {
        districtCode: "10105",
        line1: "Calle Ficticia 123",
        unit: "",
        postalCode: "10105",
      }),
    ).toBe("Calle Ficticia 123; Zapote, San José, San José, 10105");
    expect(
      previewLine(CR_PROVINCES, { districtCode: "", line1: "x", unit: "", postalCode: "" }),
    ).toBeNull();
  });
});

describe("note counter", () => {
  it("counts down from 200, an emoji as one", () => {
    expect(noteLeft("")).toBe(200);
    expect(noteLeft("Portón verde 🌴")).toBe(186);
    expect(noteLeft("x".repeat(205))).toBe(-5);
  });
});

describe("error summary", () => {
  it("orders fields as the page does, unknown ones last", () => {
    expect(
      errorSummary({
        "healthCenter.phone": ["invalid_phone"],
        mystery: ["x"],
        checkInNote: ["too long"],
        "address.districtCode": ["bad"],
        "wifi.password.value": [],
      }),
    ).toEqual(["checkInNote", "address.districtCode", "healthCenter.phone", "mystery"]);
    expect(errorSummary(undefined)).toEqual([]);
    expect(fieldId("address.districtCode")).toBe("house-address-districtCode");
  });
});

describe("the PUT body", () => {
  it("omits untouched codes and the Wi-Fi password, so no identity check is asked", () => {
    const body = houseBody(formFromHouse(SAVED), SAVED);
    expect(body).not.toHaveProperty("gateCode");
    expect(body).not.toHaveProperty("lockboxCode");
    expect(body.wifi).toEqual({ network: "CasaDemo" });
    expect(body).toMatchObject({
      version: SAVED.version,
      accessMethod: "keybox",
      address: { country: "CR", districtCode: "10105", city: null, region: null },
      healthCenter: null,
    });
  });

  it("sends typed codes the method needs, and the password switch", () => {
    const form = {
      ...formFromHouse(SAVED),
      accessMethod: "gate_keybox" as const,
      codes: { gate: " 418273 ", lockbox: "", wifi: "" },
      wifiPublic: true,
      healthName: "EBAIS Zapote",
      healthPhone: "2222-3333",
    };
    const body = houseBody(form, SAVED);
    expect(body.gateCode).toBe("418273");
    expect(body).not.toHaveProperty("lockboxCode");
    expect(body.wifi.password).toEqual({ public: true });
    expect(body.healthCenter).toEqual({
      name: "EBAIS Zapote",
      phone: "2222-3333",
      hours: null,
      pin: null,
    });
    const keybox = houseBody(
      { ...form, accessMethod: "keybox", codes: { gate: "1111", lockbox: "2222", wifi: "Nueva1" } },
      SAVED,
    );
    expect(keybox).not.toHaveProperty("gateCode");
    expect(keybox.lockboxCode).toBe("2222");
    expect(keybox.wifi.password).toEqual({ value: "Nueva1", public: true });
  });

  it("keeps the typed cantón outside Costa Rica", () => {
    const body = houseBody(
      { ...formFromHouse(SAVED), country: "PA", districtCode: "10105", city: "Boquete" },
      SAVED,
    );
    expect(body.address).toMatchObject({ country: "PA", districtCode: null, city: "Boquete" });
  });
});
