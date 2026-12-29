import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { accountHouseHref, staffGuideHref } from "../lib/admin/guide-view";

const WS = "11111111-1111-4111-8111-111111111111";
const HOUSE = "22222222-2222-4222-8222-222222222222";

/** Spec 047 part A: «Ver la guía» in Admin and its way back to the house's sheet. */
describe("the Admin guide view (spec 047 part A)", () => {
  it("opens in Admin, in a language when one is chosen", () => {
    expect(staffGuideHref("es", WS, HOUSE)).toBe(
      `/es/admin/accounts/${WS}/properties/${HOUSE}/guide`,
    );
    expect(staffGuideHref("en", WS, HOUSE, "en")).toBe(
      `/en/admin/accounts/${WS}/properties/${HOUSE}/guide?lang=en`,
    );
  });

  it("goes back to the account's panel on the house's sheet", () => {
    expect(accountHouseHref("es", WS, HOUSE)).toBe(
      `/es/admin/accounts?account=${WS}&house=${HOUSE}`,
    );
  });

  it("never links the public guide and draws no inline style (the portal CSP, #154)", () => {
    for (const file of [
      "components/admin/staff-guide-view.tsx",
      "components/admin/account-house-sheet.tsx",
      "app/[locale]/(admin)/admin/accounts/[workspaceId]/properties/[propertyId]/guide/page.tsx",
    ]) {
      const source = readFileSync(resolve(__dirname, "..", file), "utf8");
      expect(source, file).not.toMatch(/["'`]\/g\//);
      expect(source, file).not.toContain("style={");
      expect(source, file).not.toContain('target="_blank"');
    }
  });
});
