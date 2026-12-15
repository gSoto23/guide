import { describe, expect, it } from "vitest";
import type { BusinessDetail } from "@guidesk/contracts";
import { closedAllWeek } from "@guidesk/domain";
import {
  businessBody,
  businessFieldErrors,
  emptyBusinessForm,
  formFromDetail,
  missingLabels,
  zoneOfPin,
  statusActions,
  statusBadgeClass,
} from "../lib/admin/businesses";

const ZONE = "7a2b0a37-0000-4000-8000-000000000001";

function detail(overrides: Partial<BusinessDetail> = {}): BusinessDetail {
  return {
    id: "b1",
    name: "Soda La Ceiba",
    category: "food",
    zone: { id: ZONE, name: "La Fortuna" },
    addressText: "200 m norte de la iglesia; La Fortuna, San Carlos, Alajuela 21007",
    contractSignedOn: "2026-12-02",
    address: { districtCode: "21007", line1: "200 m norte de la iglesia", postalCode: "21007" },
    pin: { latitude: 10.47, longitude: -84.64 },
    hours: { ...closedAllWeek(), mon: [{ open: "08:00", close: "14:00" }] },
    links: { instagram: "https://instagram.com/ceiba", tiktok: null, website: null },
    booking: {
      enabled: true,
      whatsapp: "50688887777",
      asksTime: true,
      asksParty: false,
      confirmedWithoutPurchaseThisMonth: 2,
    },
    status: "active",
    statusReason: null,
    statusChangedAt: "2026-12-02T15:00:00.000Z",
    revision: 3,
    missing: ["photo", "offer"],
    photos: [],
    offers: [],
    accesses: [],
    history: [],
    demo: false,
    ...overrides,
  };
}

/** The business form's data rules (spec 027 T026, FR-014, FR-015, Q16). */
describe("business form", () => {
  it("shows the zone the pin gives: the nearest center that contains it, or none (spec 028 FR-007)", () => {
    const fortuna = {
      id: ZONE,
      slug: "la-fortuna",
      name: "La Fortuna",
      codePrefix: "LF",
      center: { latitude: 10.47089, longitude: -84.64535 },
      radiusKm: 10,
      demo: false,
    };
    const near = {
      ...fortuna,
      id: "z2",
      slug: "el-castillo",
      name: "El Castillo",
      codePrefix: "ECA",
      center: { latitude: 10.43, longitude: -84.72 },
      radiusKm: 15,
    };
    expect(zoneOfPin([fortuna], { latitude: 10.4755, longitude: -84.6185 })?.name).toBe(
      "La Fortuna",
    );
    // Inside both circles: the nearer center wins.
    expect(zoneOfPin([fortuna, near], { latitude: 10.44, longitude: -84.7 })?.name).toBe(
      "El Castillo",
    );
    expect(zoneOfPin([fortuna, near], { latitude: 10.4755, longitude: -84.6185 })?.name).toBe(
      "La Fortuna",
    );
    expect(zoneOfPin([fortuna], { latitude: 9.93, longitude: -84.08 })).toBeNull();
    expect(zoneOfPin([fortuna], null)).toBeNull();
  });

  it("matches zones of the business's kind only, as the database does (spec 031b R2)", () => {
    const real = {
      id: ZONE,
      slug: "la-fortuna",
      name: "La Fortuna",
      codePrefix: "LF",
      center: { latitude: 10.47089, longitude: -84.64535 },
      radiusKm: 10,
      demo: false,
    };
    const demo = { ...real, id: "z-demo", slug: "demo", name: "Zona Demo", codePrefix: "DEM" };
    const pin = { latitude: 10.4755, longitude: -84.6185 };
    expect(zoneOfPin([{ ...demo, demo: true }, real], pin)?.name).toBe("La Fortuna");
    expect(zoneOfPin([{ ...demo, demo: true }, real], pin, true)?.name).toBe("Zona Demo");
    expect(zoneOfPin([real], pin, true)).toBeNull();
  });

  it("sends no address without a distrito, and blanks as null", () => {
    const body = businessBody({ ...emptyBusinessForm(), name: "  Tours Arenal  ", line1: "x" });
    expect(body).toMatchObject({
      name: "Tours Arenal",
      contractSignedOn: null,
      address: null,
      pin: null,
      links: { instagram: null, tiktok: null, website: null },
      booking: { enabled: false, whatsapp: null, asksTime: true, asksParty: true },
    });
    expect(Object.values(body.hours).every((ranges) => ranges.length === 0)).toBe(true);
  });

  it("round-trips a business, with the postal code left to the distrito when blank", () => {
    const form = formFromDetail(detail());
    expect(form).toMatchObject({ whatsapp: "+50688887777", contractSignedOn: "2026-12-02" });
    expect(businessBody(form)).toMatchObject({
      address: { districtCode: "21007", line1: "200 m norte de la iglesia", postalCode: "21007" },
      booking: { enabled: true, whatsapp: "+50688887777" },
      links: { instagram: "https://instagram.com/ceiba", tiktok: null },
    });
    expect(businessBody({ ...form, postalCode: " " }).address?.postalCode).toBeNull();
  });

  it("keeps the API's field paths, the distrito's included", () => {
    expect(businessFieldErrors({ status: 422, code: "unknown_district" })).toBeNull();
    expect(
      businessFieldErrors({
        status: 422,
        code: "validation_failed",
        fields: { "address.districtCode": ["unknown_district"] },
      }),
    ).toEqual({ "address.districtCode": ["unknown_district"] });
    expect(
      businessFieldErrors({
        status: 422,
        code: "validation_failed",
        fields: { "links.instagram": ["invalid_link"] },
      }),
    ).toEqual({ "links.instagram": ["invalid_link"] });
    expect(businessFieldErrors({ status: 409, code: "version_conflict" })).toBeNull();
  });

  it("offers the status changes the rules allow, with pills by meaning (C3)", () => {
    expect(statusActions("active")).toEqual(["warned", "out"]);
    expect(statusActions("warned")).toEqual(["active", "out"]);
    expect(statusActions("out")).toEqual(["active"]);
    expect(statusBadgeClass("active")).toBe("badge badge-success");
    expect(statusBadgeClass("warned")).toBe("badge badge-waiting");
    expect(statusBadgeClass("out")).toBe("badge badge-neutral");
    expect(missingLabels(["photo", "pin"])).toEqual(["pin", "photo"]);
  });
});
