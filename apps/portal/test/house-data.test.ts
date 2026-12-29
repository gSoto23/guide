import { describe, expect, it } from "vitest";
import type { HouseData } from "@guidesk/contracts";
import { CR_PROVINCES } from "@guidesk/domain/cr-divisions";
import {
  cantonsOf,
  crAddressErrors,
  districtsOf,
  errorsOf,
  errorSummary,
  fieldId,
  formErrors,
  formFromHouse,
  houseBody,
  noteLeft,
  postalAfterDistrict,
  previewLine,
  selectionOf,
} from "../lib/house-data";
import { addressErrorsOfFacts } from "../lib/properties-api";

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
  checkInNoteSet: false,
  publicExample: false,
  savedCodes: [],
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

  it("lists a nested path once, under the field it shows by", () => {
    const fields = {
      "pin.latitude": ["too big"],
      "pin.longitude": ["too big"],
      "healthCenter.pin.latitude": ["too big"],
      "address.city": ["too long"],
    };
    expect(errorSummary(fields)).toEqual(["address.city", "pin", "healthCenter.pin"]);
    // In Costa Rica the cantón comes from the distrito, so its error shows there.
    expect(errorSummary(fields, true)).toEqual(["address.districtCode", "pin", "healthCenter.pin"]);
    expect(errorsOf(fields, "pin")).toEqual(["too big", "too big"]);
    expect(errorsOf(fields, "healthCenter.pin")).toEqual(["too big"]);
    expect(errorsOf(fields, "address.districtCode", true)).toEqual(["too long"]);
    expect(errorsOf(fields, "address.districtCode")).toEqual([]);
  });
});

describe("Costa Rica address errors by the field (FR-017)", () => {
  it("renames the core facts' fields to the address fields", () => {
    expect(
      addressErrorsOfFacts({
        districtCode: ["unknown_district"],
        addressLine1: ["Too small"],
        addressUnit: ["Too big"],
        city: ["Too small"],
        name: ["Too small"],
      }),
    ).toEqual({
      "address.districtCode": ["unknown_district"],
      "address.line1": ["Too small"],
      "address.unit": ["Too big"],
      "address.city": ["Too small"],
      name: ["Too small"],
    });
    expect(addressErrorsOfFacts(undefined)).toBeUndefined();
  });

  it("asks for the distrito when the cantón is missing because none is chosen", () => {
    const noDistrict = addressErrorsOfFacts({ city: ["Too small"], addressLine1: ["Too small"] });
    expect(crAddressErrors(noDistrict, "")).toEqual({
      districtCode: "chooseDistrict",
      line1: "invalid",
    });
    expect(crAddressErrors(noDistrict, "10105")).toEqual({
      districtCode: "invalid",
      line1: "invalid",
    });
    expect(
      crAddressErrors(
        { "address.districtCode": ["unknown_district"], "address.unit": ["x"] },
        "99999",
      ),
    ).toEqual({ districtCode: "unknownDistrict", unit: "invalid" });
    expect(crAddressErrors(undefined, "")).toEqual({});
  });
});

/** A form whose house has its pin, as saving needs (spec 028 FR-008a). */
const PIN = { latitude: 9.92, longitude: -84.05 };
const placed = () => ({ ...formFromHouse(SAVED), pin: PIN });

describe("errors found before saving", () => {
  it("asks for the house's pin (spec 028 FR-008a)", () => {
    expect(formErrors(formFromHouse(SAVED))).toEqual({ pin: ["pin_required"] });
    expect(formErrors(placed())).toBeUndefined();
  });

  it("asks for the health center's name when its other data is set", () => {
    const form = placed();
    expect(formErrors(form)).toBeUndefined();
    expect(formErrors({ ...form, healthPhone: "2222-3333" })).toEqual({
      "healthCenter.name": ["name_required"],
    });
    expect(formErrors({ ...form, healthHours: "24 horas" })).toBeDefined();
    expect(formErrors({ ...form, healthPin: { latitude: 9.9, longitude: -84 } })).toBeDefined();
    expect(formErrors({ ...form, healthName: "  ", healthPhone: "2222-3333" })).toBeDefined();
    expect(
      formErrors({ ...form, healthName: "EBAIS Zapote", healthPhone: "2222-3333" }),
    ).toBeUndefined();
  });
});

describe("the PUT body", () => {
  it("omits untouched codes and the Wi-Fi password, so no identity check is asked", () => {
    const body = houseBody(placed(), SAVED);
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
      ...placed(),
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

  it("deletes a saved code the method no longer uses only when the host asks", () => {
    const form = { ...placed(), accessMethod: "gate" as const };
    expect(houseBody(form, SAVED)).not.toHaveProperty("lockboxCode");
    const body = houseBody({ ...form, remove: { gate: false, lockbox: true } }, SAVED);
    expect(body.lockboxCode).toBeNull();
    expect(body).not.toHaveProperty("gateCode");
    // A code the method still needs is never deleted by the switch.
    const kept = houseBody({ ...placed(), remove: { gate: false, lockbox: true } }, SAVED);
    expect(kept).not.toHaveProperty("lockboxCode");
  });

  // Spec 046 FR-C15, B1, B3: support replaces values and never deletes or reveals them.
  const TYPED_WIFI = ["Casa", "Demo", "2"].join("");
  it("in a support access, deletes no code, shares no stored password and sends the note only when written", () => {
    const form = { ...placed(), accessMethod: "gate" as const, wifiPublic: true };
    const support = houseBody({ ...form, remove: { gate: false, lockbox: true } }, SAVED, {
      support: true,
    });
    expect(support).not.toHaveProperty("lockboxCode");
    expect(support.wifi).toEqual({ network: "CasaDemo" });
    expect(support).not.toHaveProperty("checkInNote");
    const typed = houseBody(
      { ...form, codes: { gate: "", lockbox: "", wifi: TYPED_WIFI }, checkInNote: " Llave azul " },
      SAVED,
      { support: true },
    );
    // A password that isn't shared stays private, even with the box ticked.
    expect(typed.wifi.password).toEqual({ value: TYPED_WIFI, public: false });
    expect(typed.checkInNote).toBe("Llave azul");
    // Making a shared password private needs no new value.
    const shared = {
      ...SAVED,
      wifi: { ...SAVED.wifi, password: { fieldId: "w1", set: true, public: true } },
    };
    expect(
      houseBody({ ...placed(), wifiPublic: false }, shared, { support: true }).wifi.password,
    ).toEqual({
      public: false,
    });
    // The host's body keeps the note key, so clearing it still deletes it.
    expect(houseBody(placed(), SAVED)).toHaveProperty("checkInNote", null);
  });

  it("keeps the typed cantón outside Costa Rica", () => {
    const body = houseBody(
      { ...placed(), country: "PA", districtCode: "10105", city: "Boquete" },
      SAVED,
    );
    expect(body.address).toMatchObject({ country: "PA", districtCode: null, city: "Boquete" });
  });
});
