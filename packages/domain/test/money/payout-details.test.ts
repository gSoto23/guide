import { describe, expect, it } from "vitest";
import {
  isCostaRicaIban,
  isSinpeMovil,
  normalizeIban,
  parsePayoutDetails,
  payoutHint,
} from "../../src/index.js";

/** Spec 031 US4 (T027; FR-026). A made-up account with valid check digits. */
const IBAN = "CR05015202001026284066";

describe("Costa Rica IBAN (FR-026)", () => {
  it("accepts 22 characters with valid ISO 7064 mod 97-10 check digits, spaces allowed", () => {
    expect(isCostaRicaIban(IBAN)).toBe(true);
    expect(normalizeIban("cr05 0152 0200 1026 2840 66")).toBe(IBAN);
  });

  it("refuses the wrong check digits, length or country", () => {
    expect(isCostaRicaIban("CR06015202001026284066")).toBe(false);
    expect(isCostaRicaIban("CR0501520200102628406")).toBe(false);
    expect(isCostaRicaIban("ES05015202001026284066")).toBe(false);
    expect(isCostaRicaIban("CR05A15202001026284066")).toBe(false);
  });
});

describe("SINPE Móvil (FR-026)", () => {
  it("accepts 8 digits starting with 5, 6, 7 or 8", () => {
    for (const number of ["50001234", "60001234", "70001234", "88885634"]) {
      expect(isSinpeMovil(number)).toBe(true);
    }
  });

  it("refuses other lengths and first digits", () => {
    for (const number of ["40001234", "20001234", "8888563", "888856341", "8888-563a"]) {
      expect(isSinpeMovil(number)).toBe(false);
    }
  });
});

describe("parsePayoutDetails (FR-025, FR-026)", () => {
  const holder = { holderName: "  Ana   Mora ", holderId: "1-0234-0567" };

  it("normalizes a valid SINPE Móvil number, the name and the ID", () => {
    expect(parsePayoutDetails({ method: "sinpe_movil", number: "8888 5634", ...holder })).toEqual({
      ok: true,
      value: {
        method: "sinpe_movil",
        number: "88885634",
        holderName: "Ana Mora",
        holderId: "102340567",
      },
    });
  });

  it("drops control, zero-width and bidi characters from the name (review NIT 12)", () => {
    const parsed = parsePayoutDetails({
      method: "sinpe_movil",
      number: "8888 5634",
      holderName: "\u202eAna\u0007 Mo\u200bra\u2066",
      holderId: "102340567",
    });
    expect(parsed).toMatchObject({ ok: true, value: { holderName: "Ana Mora" } });
    expect(
      parsePayoutDetails({
        method: "iban",
        number: IBAN,
        holderName: "\u202e\u0007A",
        holderId: "102340567",
      }),
    ).toEqual({ ok: false, problem: "invalid_holder" });
  });

  it("names the field that is wrong", () => {
    expect(parsePayoutDetails({ method: "iban", number: "CR00 1234", ...holder })).toEqual({
      ok: false,
      problem: "invalid_iban",
    });
    expect(parsePayoutDetails({ method: "sinpe_movil", number: "2222 3333", ...holder })).toEqual({
      ok: false,
      problem: "invalid_sinpe",
    });
    for (const wrong of [
      { holderName: "A", holderId: "102340567" },
      { holderName: "x".repeat(101), holderId: "102340567" },
      { holderName: "Ana Mora", holderId: "1234" },
      { holderName: "Ana Mora", holderId: "1".repeat(21) },
      { holderName: "Ana Mora", holderId: "1023#0567" },
    ]) {
      expect(parsePayoutDetails({ method: "iban", number: IBAN, ...wrong })).toEqual({
        ok: false,
        problem: "invalid_holder",
      });
    }
  });
});

describe("payoutHint (FR-027)", () => {
  it("shows the method and the last 4 digits only", () => {
    expect(payoutHint("iban", IBAN)).toBe("IBAN ···· 4066");
    expect(payoutHint("sinpe_movil", "88885634")).toBe("SINPE Móvil ···· 5634");
  });
});
