import { describe, expect, it } from "vitest";
import {
  accessMethodAfter,
  accessRows,
  missingCodes,
  requiredCodes,
  textHasCode,
} from "../../src/properties/house-data.js";

describe("house data rules (spec 026)", () => {
  it("lists the codes each method needs", () => {
    expect(requiredCodes("keybox")).toEqual(["lockbox"]);
    expect(requiredCodes("gate")).toEqual(["gate"]);
    expect(requiredCodes("gate_keybox")).toEqual(["gate", "lockbox"]);
    expect(requiredCodes("in_person")).toEqual([]);
    expect(requiredCodes(null)).toEqual([]);
  });

  it("reports the missing codes", () => {
    expect(missingCodes("gate_keybox", { gate: true, lockbox: false })).toEqual(["lockbox"]);
    expect(missingCodes("reception", { gate: false, lockbox: false })).toEqual([]);
  });

  it("shows two rows for a gate and keybox house", () => {
    expect(accessRows("gate_keybox")).toEqual(["gate", "keybox"]);
    expect(accessRows("reception")).toEqual(["reception"]);
    expect(accessRows(null)).toEqual([]);
  });

  it("finds a saved code in the text, ignoring spaces and separators", () => {
    expect(textHasCode("El código de la caja es 4 8 1 5.", ["4815"])).toBe(true);
    expect(textHasCode("Portón: 12-34-56", ["123456"])).toBe(true);
    expect(textHasCode("La caja está junto al portón.", ["4815"])).toBe(false);
    expect(textHasCode("Piso 12", ["12"])).toBe(false);
  });
});

describe("the access method after a code fills its slot (spec 044 FR-B06)", () => {
  it("takes the code's own method when none is set", () => {
    expect(accessMethodAfter(null, "gate_code")).toBe("gate");
    expect(accessMethodAfter(null, "lockbox_code")).toBe("keybox");
  });

  it("joins a gate and a keybox", () => {
    expect(accessMethodAfter("gate", "lockbox_code")).toBe("gate_keybox");
    expect(accessMethodAfter("keybox", "gate_code")).toBe("gate_keybox");
    expect(accessMethodAfter("gate_keybox", "gate_code")).toBe("gate_keybox");
    expect(accessMethodAfter("gate", "gate_code")).toBe("gate");
  });

  it("never changes «En persona» or «Recepción», and the Wi-Fi leaves it alone", () => {
    expect(accessMethodAfter("in_person", "lockbox_code")).toBe("in_person");
    expect(accessMethodAfter("reception", "gate_code")).toBe("reception");
    expect(accessMethodAfter(null, "wifi_password")).toBeNull();
    expect(accessMethodAfter("keybox", "wifi_password")).toBe("keybox");
  });
});
