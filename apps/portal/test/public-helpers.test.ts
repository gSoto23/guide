import { describe, expect, it } from "vitest";
import { publicCatalog } from "../lib/public/catalog";
import { legalDate } from "../lib/public/legal";
import { planGrid } from "../lib/public/plans";
import { alternates, publicUrls, robotsAllow } from "../lib/public/routes";
import { isEmail } from "../lib/email";
import { inLanguage, publicSettings } from "../lib/public/settings";
import { complete, fill, usableLines } from "../lib/public/text";

describe("public settings (feature 014 research R4)", () => {
  it("uses the defaults when nothing is set", () => {
    expect(publicSettings({})).toEqual({
      contactEmail: null,
      companyName: "Guidesk",
      portalUrl: "http://localhost:3000",
      demoGuideUrl: null,
    });
  });

  it("reads a valid contact, a company, and the portal origin", () => {
    expect(
      publicSettings({
        CONTACT_EMAIL: " hola@example.com ",
        COMPANY_NAME: "Example S.A.",
        PORTAL_URL: "https://app.example.com/",
        DEMO_GUIDE_URL: " https://g.example.com/g/demo/es ",
      }),
    ).toEqual({
      contactEmail: "hola@example.com",
      companyName: "Example S.A.",
      portalUrl: "https://app.example.com",
      demoGuideUrl: "https://g.example.com/g/demo/es",
    });
  });

  it("only links an HTTPS demo guide, or plain HTTP on this machine (feature 023)", () => {
    expect(
      publicSettings({ DEMO_GUIDE_URL: "http://g.example.com/g/demo" }).demoGuideUrl,
    ).toBeNull();
    expect(publicSettings({ DEMO_GUIDE_URL: "javascript:alert(1)" }).demoGuideUrl).toBeNull();
    expect(publicSettings({ DEMO_GUIDE_URL: "http://localhost:3001/g/demo/es" }).demoGuideUrl).toBe(
      "http://localhost:3001/g/demo/es",
    );
  });

  it("opens the example guide in the page's language (spec 042 FR-011)", () => {
    expect(inLanguage("https://g.example.com/s/abc", "en")).toBe(
      "https://g.example.com/s/abc?lang=en",
    );
    expect(inLanguage("https://g.example.com/g/demo?lang=en", "es")).toBe(
      "https://g.example.com/g/demo?lang=es",
    );
  });

  it("treats an invalid contact or an overlong company as unset", () => {
    const settings = publicSettings({
      CONTACT_EMAIL: "not an email",
      COMPANY_NAME: "x".repeat(121),
    });
    expect(settings.contactEmail).toBeNull();
    expect(settings.companyName).toBe("Guidesk");
  });

  it("checks email shapes without a regular expression", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("a@@b.co")).toBe(false);
    expect(isEmail("@b.co")).toBe(false);
    expect(isEmail("a b@c.co")).toBe(false);
  });
});

describe("public text helpers", () => {
  it("fills known placeholders and keeps unknown ones", () => {
    expect(fill("© {year} {company} {other}", { year: "2026", company: "Guidesk" })).toBe(
      "© 2026 Guidesk {other}",
    );
  });

  it("drops lines whose placeholders have no value (no contact address)", () => {
    expect(complete("Write to {email}.", {})).toBe(false);
    expect(usableLines(["One.", "Write to {email}.", "{company} two."], { company: "G" })).toEqual([
      "One.",
      "G two.",
    ]);
  });

  it("shows markup in a setting as text, not as markup (AC-SEC-007)", () => {
    // The helper returns plain strings; React renders them as text nodes.
    expect(fill("{company}", { company: "<b>x</b>" })).toBe("<b>x</b>");
  });
});

describe("plans on the home page (spec 034a FR-014; feature 014 FR-002, feature 023 grid)", () => {
  const values = (grid: ReturnType<typeof planGrid>, id: string) =>
    grid.rows.find((row) => row.id === id)!.cells.map((cell) => `${cell.value} ${cell.note}`);

  it("come from the product's prices and replies", () => {
    const grid = planGrid("es", publicCatalog("es"));
    expect(grid.columns.map((column) => column.id)).toEqual(["free", "pro", "business"]);
    expect(grid.columns.map((column) => `${column.price} ${column.priceNote}`)).toEqual([
      "USD\u00a00 al mes por propiedad",
      "USD\u00a05 al mes por propiedad",
      "USD\u00a010 al mes por propiedad",
    ]);
    expect(values(grid, "properties")).toEqual([
      "Hasta 2 propiedades por cuenta, sin tarjeta",
      "Sin límite propiedades en este plan",
      "Sin límite propiedades en este plan",
    ]);
    expect(values(grid, "replies")).toEqual([
      "50 al mes respuestas de IA por cuenta",
      "100 al mes respuestas de IA por propiedad",
      "200 al mes respuestas de IA por propiedad",
    ]);
    // Spec 034a FR-005: no seats row.
    expect(grid.rows.map((row) => row.id)).toEqual(["properties", "replies"]);
  });

  it("read in English", () => {
    const grid = planGrid("en", publicCatalog("en"));
    expect(values(grid, "properties")[0]).toBe("Up to 2 properties per account, no card needed");
    expect(values(grid, "replies")[2]).toBe("200 a month AI replies per property");
    expect(grid.columns[1]?.price).toBe("USD\u00a05");
    expect(grid.columns[1]?.priceNote).toBe("a month per property");
  });
});

describe("public routes (feature 014 contracts/public-pages.md)", () => {
  it("list the six public URLs", () => {
    expect(publicUrls("https://app.example.com").map((entry) => entry.url)).toEqual([
      "https://app.example.com/es",
      "https://app.example.com/en",
      "https://app.example.com/es/privacy",
      "https://app.example.com/en/privacy",
      "https://app.example.com/es/terms",
      "https://app.example.com/en/terms",
    ]);
  });

  it("give each page's alternates", () => {
    expect(alternates("https://x.test", "/terms")).toEqual({
      es: "https://x.test/es/terms",
      en: "https://x.test/en/terms",
    });
  });

  it("allow only the public paths in robots", () => {
    expect(robotsAllow()).toEqual([
      "/es$",
      "/en$",
      "/es/privacy",
      "/en/privacy",
      "/es/terms",
      "/en/terms",
    ]);
  });
});

describe("legal date", () => {
  it("is written in the reader's language", () => {
    expect(legalDate("es", "2026-11-19")).toBe("19 de noviembre de 2026");
    expect(legalDate("en", "2026-11-19")).toBe("November 19, 2026");
  });
});
