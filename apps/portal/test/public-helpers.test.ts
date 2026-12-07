import { describe, expect, it } from "vitest";
import { publicCatalog } from "../lib/public/catalog";
import { legalDate } from "../lib/public/legal";
import { planGrid } from "../lib/public/plans";
import { alternates, publicUrls, robotsAllow } from "../lib/public/routes";
import { isEmail, publicSettings } from "../lib/public/settings";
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

describe("plans on the home page (feature 014 FR-002, feature 023 compare grid)", () => {
  const values = (grid: ReturnType<typeof planGrid>, id: string) =>
    grid.rows.find((row) => row.id === id)!.cells.map((cell) => `${cell.value} ${cell.note}`);

  it("come from the product's limits and fees", () => {
    const grid = planGrid("es", publicCatalog("es"));
    expect(grid.columns.map((column) => column.id)).toEqual(["free", "pro", "business"]);
    expect(grid.columns.map((column) => column.price)).toEqual([
      "USD 0",
      "Precio por anunciar",
      "Precio por anunciar",
    ]);
    expect(values(grid, "properties")).toEqual([
      "2 propiedades activas",
      "Sin límite propiedades activas",
      "Sin límite propiedades activas",
    ]);
    // Feature 019: Pro and Business pool 300 per property with minimums of 500 and 1,000.
    expect(values(grid, "replies")).toEqual([
      "500 al mes respuestas de IA",
      "300 por propiedad respuestas de IA al mes, mínimo 500",
      "300 por propiedad respuestas de IA al mes, mínimo 1000",
    ]);
    expect(values(grid, "seats")).toEqual([
      "1 puesto del equipo",
      "3 puestos del equipo",
      "Sin límite puestos del equipo",
    ]);
    const fees = values(grid, "fee");
    expect(fees[0]).toMatch(/^10\s?%/);
    expect(fees[1]).toMatch(/^7\s?%/);
    expect(fees[2]).toMatch(/^5\s?%/);
  });

  it("read in English", () => {
    const grid = planGrid("en", publicCatalog("en"));
    expect(values(grid, "properties")[0]).toBe("2 active properties");
    expect(values(grid, "replies")[2]).toBe("300 per property AI replies a month, at least 1,000");
    expect(values(grid, "seats")[0]).toBe("1 team seat");
    expect(grid.columns[1]?.price).toBe("Price to be announced");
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
