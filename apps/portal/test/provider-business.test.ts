import { afterEach, describe, expect, it, vi } from "vitest";
import { currentProviderDestination } from "../components/provider/destinations";
import { chooseAccess, readChosenBusiness, rememberChosenBusiness } from "../lib/provider/business";
import { formatColones, formatPercent, formatShortDay } from "../lib/provider/format";
import { readReturnTo, rememberReturnTo } from "../lib/sign-in-email";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const ACCESSES = [{ businessId: "a" }, { businessId: "b" }];

describe("the chosen business (spec 029 FR-005)", () => {
  it("keeps the stored business while it is one of the accesses, else the first", () => {
    expect(chooseAccess(ACCESSES, "b")).toEqual({ businessId: "b" });
    expect(chooseAccess(ACCESSES, null)).toEqual({ businessId: "a" });
    expect(chooseAccess(ACCESSES, "otro")).toEqual({ businessId: "a" });
    expect(chooseAccess([], "a")).toBeNull();
  });

  it("is kept in localStorage, and works without it", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    expect(readChosenBusiness()).toBeNull();
    rememberChosenBusiness("b");
    expect(readChosenBusiness()).toBe("b");
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(readChosenBusiness()).toBeNull();
    expect(() => rememberChosenBusiness("a")).not.toThrow();
  });
});

describe("the return path after the provider sign-in", () => {
  it("accepts the panel's pages and nothing else", () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    for (const path of [
      "/es/provider",
      "/en/provider/welcome",
      "/es/provider/purchases",
      "/es/provider/statement/history",
      "/es/provider/validate/LF-7K3Q-M9P2",
      "/en/provider/validate/LF-7K3Q-M9P2/redeem",
    ]) {
      rememberReturnTo(path);
      expect(readReturnTo()).toBe(path);
    }
    for (const path of [
      "https://example.com/es/provider",
      "/es/provider/../properties",
      "/es/provider/validate/<script>",
      "/fr/provider",
      "//example.com",
      // The purchase form is the code's page since spec 039; its old address is gone.
      "/es/provider/validate/LF-7K3Q-M9P2/purchase",
    ]) {
      sessionStorage.removeItem("guidesk.returnTo");
      rememberReturnTo(path);
      expect(readReturnTo()).toBeNull();
    }
  });
});

describe("the return path to the admin (spec 039)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps an admin page, where an invited administrator starts, and nothing around it", () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    for (const path of ["/es/admin", "/en/admin/users", "/es/admin/purchases"]) {
      rememberReturnTo(path);
      expect(readReturnTo()).toBe(path);
    }
    for (const path of [
      "/es/admin/../properties",
      "/es/admin/users/x",
      "/es/administrator",
      "//evil.example",
      "//evil.example/es/admin",
      "https://evil.example",
      "https://evil.example/es/admin",
      "/\\evil.example/es/admin",
      "/es/admin?next=//evil.example",
    ]) {
      sessionStorage.removeItem("guidesk.returnTo");
      rememberReturnTo(path);
      expect(readReturnTo()).toBeNull();
    }
  });
});

describe("the panel's places", () => {
  it("puts the welcome, the result and its forms under Validar", () => {
    expect(currentProviderDestination("/es/provider")).toBe("validate");
    expect(currentProviderDestination("/es/provider/validate/LF-1/redeem")).toBe("validate");
    expect(currentProviderDestination("/en/provider/purchases")).toBe("purchases");
    expect(currentProviderDestination("/es/provider/statement/history")).toBe("statement");
    expect(currentProviderDestination("/es/provider/welcome")).toBe("validate");
    expect(currentProviderDestination("/es/provider/sign-in")).toBeNull();
  });
});

describe("money and rates", () => {
  it("formats whole colones and percents from basis points", () => {
    expect(formatColones("es", 18_000).replace(/\s/g, " ")).toBe("₡18 000");
    expect(formatColones("en", 18_000)).toBe("₡18,000");
    // Spec 039 review: nothing owed is «₡0», never «-₡0» from a negated empty sum.
    expect(formatColones("es", -0)).toBe("₡0");
    expect(formatColones("en", -0)).toBe("₡0");
    // Spec 039 review: «10 %» with a no-break space, as Intl writes it in Spanish.
    expect(formatPercent("es", 1000)).toBe("10\u00a0%");
    expect(formatPercent("es", 250)).toBe("2,5\u00a0%");
    expect(formatPercent("en", 750)).toBe("7.5%");
    expect(formatShortDay("es", "2026-12-14")).toBe("14 dic");
  });
});
