import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { BusinessDetail, BusinessListItem } from "@guidesk/contracts";
import { closedAllWeek } from "@guidesk/domain";
import {
  businessBody,
  businessFieldErrors,
  emptyBusinessForm,
  filterBusinesses,
  formFromDetail,
  lastStatementLine,
  listStateOf,
  missingLabels,
  NO_ZONE,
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
    sales: { month: "2026-12", salesCrc: 0, purchases: 0, commissionCrc: 0 },
    lastStatement: null,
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

  it("matches every zone alike, as the database does since spec 039", () => {
    const fortuna = {
      id: ZONE,
      slug: "la-fortuna",
      name: "La Fortuna",
      codePrefix: "LF",
      center: { latitude: 10.47089, longitude: -84.64535 },
      radiusKm: 10,
    };
    const same = { ...fortuna, id: "z-other", slug: "otra", name: "Otra zona", codePrefix: "AA" };
    const pin = { latitude: 10.4755, longitude: -84.6185 };
    // Same center and radius: the lower code prefix wins, whichever zone was made first.
    expect(zoneOfPin([fortuna, same], pin)?.name).toBe("Otra zona");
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

  describe("«Comercios» (spec 039, drawing 02)", () => {
    const item = (overrides: Partial<BusinessListItem>): BusinessListItem => ({
      id: "b",
      name: "Soda La Ceiba",
      category: "food",
      zone: { id: ZONE, name: "La Fortuna" },
      status: "active",
      statusReason: null,
      missing: [],
      photoUrl: null,
      offer: { guestDiscountBp: 1000, businessPaysBp: 1200 },
      monthSalesCrc: 16_500,
      ...overrides,
    });
    const items = [
      item({ id: "1", name: "Café y Cacao La Loma" }),
      item({ id: "2", name: "Bosque Nuboso Tours", status: "warned", missing: ["photo"] }),
      item({ id: "3", name: "Volcán Aventura", missing: ["offer"], offer: null }),
      item({ id: "4", name: "Tienda Vieja", status: "out", zone: null }),
    ];

    it("shows one state per business: out and warned first, then incomplete, then active", () => {
      expect(items.map(listStateOf)).toEqual(["active", "warned", "incomplete", "out"]);
      expect(statusBadgeClass("incomplete")).toBe("badge badge-neutral");
    });

    it("counts every chip over the whole list and keeps what the chip, zone and search keep", () => {
      const all = filterBusinesses(items, { state: "all", zone: "", search: "" });
      expect(all.counts).toEqual({ all: 4, active: 1, warned: 1, incomplete: 1, out: 1 });
      expect(all.shown).toHaveLength(4);
      const incomplete = filterBusinesses(items, { state: "incomplete", zone: "", search: "" });
      expect(incomplete.shown.map((found) => found.id)).toEqual(["3"]);
      expect(incomplete.counts.all).toBe(4);
      // Without accents or case, every word.
      const search = filterBusinesses(items, { state: "all", zone: "", search: "cafe LOMA" });
      expect(search.shown.map((found) => found.id)).toEqual(["1"]);
      const noZone = filterBusinesses(items, { state: "all", zone: NO_ZONE, search: "" });
      expect(noZone.shown.map((found) => found.id)).toEqual(["4"]);
      const zone = filterBusinesses(items, { state: "active", zone: ZONE, search: "" });
      expect(zone.shown.map((found) => found.id)).toEqual(["1"]);
    });
  });
});

describe("a business's newest statement (spec 039 FR-107)", () => {
  const t = createTranslator({
    locale: "es",
    messages: es,
    namespace: "admin.businesses",
  }) as unknown as (key: string, values?: Record<string, string | number>) => string;
  const format = {
    month: "Noviembre",
    money: (crc: number) => `₡${crc}`,
    day: (value: string) => (value === "2026-12-08" ? "8 dic" : value),
  };
  const last = { month: "2026-11", paidOn: null } as const;

  it("says what the business pays, and when it paid", () => {
    expect(lastStatementLine(t, { ...last, totalCrc: 25440, status: "sent" }, format)).toBe(
      "Noviembre: ₡25440, por cobrar",
    );
    expect(
      lastStatementLine(
        t,
        { ...last, totalCrc: 25440, status: "paid", paidOn: "2026-12-08" },
        format,
      ),
    ).toBe("Noviembre: ₡25440, pagado el 8 dic");
  });

  it("says Guidesk pays when souvenirs outweigh the commission, as Cobros does", () => {
    const owed = lastStatementLine(t, { ...last, totalCrc: -9500, status: "sent" }, format);
    expect(owed).toBe("Noviembre: Guidesk le paga ₡9500");
    expect(owed).not.toContain("-");
    expect(
      lastStatementLine(
        t,
        { ...last, totalCrc: -9500, status: "paid", paidOn: "2026-12-08" },
        format,
      ),
    ).toBe("Noviembre: Guidesk le pagó ₡9500 el 8 dic");
  });
});
